import { PAUSE_MS, QUEUE_CONCURRENCY, QUEUE_GAP } from '../constants.js';
import { getConfig } from './config.js';
import {
  breakerPause,
  getDeadUntil,
  getEndpointFails,
  incEndpointFails,
  isBreakerPaused,
  resetBreakerState,
  targetLang,
  translate,
} from './api.js';
import { cacheGet, cacheKey, cacheSet, dedupe, loadCache } from './cache.js';
import { commentIdOf, commentText, isReplyVM, st, states, textNodeOf } from './dom.js';
import { isSameLang } from './lang.js';
import { friendlyError, mountBox, removeBox, renderResult, setBoxSub, setSkeleton, setState } from './ui/box.js';
import { toast } from './ui/toast.js';
import { hash32, log, norm, now } from './utils.js';

const queue = new Set();
let running = 0;
let queueTimer = 0;
let pumpQueued = false;
let pausedUntil = 0;
let epoch = 0; // 目标语言变化/换页时 +1，丢弃在途请求的结果

let queueHooks = {
  onSettled: () => {},
  onBreakerChange: () => {},
};

export function setQueueHooks(hooks) {
  Object.assign(queueHooks, hooks);
}

export function getEpoch() {
  return epoch;
}

export function bumpEpoch() {
  epoch++;
  return epoch;
}

export function isQueuePaused() {
  return pausedUntil > now() || isBreakerPaused();
}

export function clearQueue() {
  clearTimeout(queueTimer);
  queueTimer = 0;
  pumpQueued = false;
  for (const vm of queue) {
    const s = states.get(vm);
    if (s) s.queued = false;
  }
  queue.clear();
}

function measureDist(vm) {
  if (!vm.getBoundingClientRect) return Infinity;
  const r = vm.getBoundingClientRect();
  return Math.abs(r.top + r.height / 2 - innerHeight / 2);
}

export function enqueueVM(vm, dist, trigger) {
  if (!vm || !vm.isConnected) return;
  const s = st(vm);
  if (trigger) s.trigger = trigger;
  if (s.queued) return;
  s.queued = true;
  s.dist = typeof dist === 'number' ? dist : measureDist(vm);
  queue.add(vm);
  schedulePump(0);
}

function schedulePump(delay) {
  if (pumpQueued) return;
  pumpQueued = true;
  clearTimeout(queueTimer);
  queueTimer = setTimeout(() => {
    pumpQueued = false;
    queueTimer = 0;
    pump();
  }, delay || 0);
}

// 入队时记录一次距离，取任务时不再读布局，避免批量入队变成 O(n²) 强制重排
function takeNext() {
  let best = null;
  let bestDist = Infinity;
  for (const vm of queue) {
    if (!vm.isConnected) {
      queue.delete(vm);
      st(vm).queued = false;
      continue;
    }
    const d = st(vm).dist;
    if (best === null || d < bestDist) { bestDist = d; best = vm; }
  }
  if (best) {
    queue.delete(best);
    st(best).queued = false;
  }
  return best;
}

export function pump() {
  if (document.hidden) { schedulePump(1200); return; }
  if (now() < pausedUntil) { schedulePump(Math.min(pausedUntil - now() + 50, 3000)); return; }
  if (pausedUntil && !isBreakerPaused()) {
    pausedUntil = 0;
    queueHooks.onBreakerChange();
  }
  while (running < QUEUE_CONCURRENCY && queue.size) {
    const vm = takeNext();
    if (!vm) break;
    running++;
    runVM(vm).then((fetched) => {
      running--;
      schedulePump(fetched ? QUEUE_GAP : 0);
    }, () => {
      running--;
      schedulePump(QUEUE_GAP);
    });
  }
}

export function pauseQueue(ms) {
  pausedUntil = Math.max(pausedUntil, now() + (ms || PAUSE_MS));
  queueHooks.onBreakerChange();
  schedulePump(0);
}

export function resetBreaker() {
  resetBreakerState();
  pausedUntil = 0;
  queueHooks.onBreakerChange();
  schedulePump(0);
}

function markSame(vm, s, sig) {
  s.same = sig;
  s.done = '';
  s.fail = '';
  if (vm.querySelector('.ytn-box')) removeBox(vm);
  queueHooks.onSettled(vm);
}

// 译文和原文几乎一样 → 说明本来就是目标语言，不打扰用户（手动触发时照常显示）
function applyResult(vm, s, sig, text, out, force) {
  if (!force && norm(out) === norm(text)) { markSame(vm, s, sig); return; }
  mountBox(vm, textNodeOf(vm));
  s.done = sig;
  s.same = '';
  s.fail = '';
  const isAuto = !force && s.trigger === 'auto';
  renderResult(vm, out, 'done', isAuto);
  queueHooks.onSettled(vm);
}

export async function runVM(vm, force, trigger) {
  const cfg = getConfig();
  if (!force && cfg.mode === 'original') return false;
  const s = st(vm);
  if (trigger) s.trigger = trigger;
  else if (force) s.trigger = 'manual';
  const srcNode = textNodeOf(vm);
  const text = commentText(vm);
  if (!srcNode || text.length < 2) return false;
  if (!cfg.translateReplies && isReplyVM(vm)) return false;

  const lang = targetLang();
  const sig = hash32(text) + '|' + lang;
  const myEpoch = epoch;
  s.sig = sig;
  if (force) resetBreaker();
  else if (s.done === sig || s.same === sig || s.fail === sig) return false;

  if (!force && cfg.skipSame && isSameLang(text, lang)) {
    markSame(vm, s, sig);
    return false;
  }

  const id = commentIdOf(vm, text);
  const key = cacheKey(text, lang);
  loadCache();
  const hit = force ? null : cacheGet(key);
  if (hit != null) {
    applyResult(vm, s, sig, text, hit, false);
    return false;
  }

  const box = mountBox(vm, srcNode);
  setBoxSub(box, '');
  setSkeleton(box, Math.min(4, Math.max(1, Math.max(text.split('\n').length, Math.ceil(text.length / 56)))));
  setState(box, 'loading');
  try {
    const out = await dedupe(key, () => translate(text, lang, id));
    if (!vm.isConnected || epoch !== myEpoch || s.sig !== sig) return true;
    cacheSet(key, out);
    s.defers = 0;
    applyResult(vm, s, sig, text, out, !!force);
    return true;
  } catch (err) {
    if (epoch !== myEpoch) return true;
    if (err && err.defer && s.defers < 3) {
      s.defers++;
      const waitMs = Math.max(1000, getDeadUntil() - now());
      pauseQueue(waitMs);
      setBoxSub(box, 'paused');
      enqueueVM(vm);
      return true;
    }
    if (err && err.message === 'paused') {
      s.defers = 0;
      pauseQueue(Math.max(1000, getDeadUntil() - now()));
      setBoxSub(box, 'paused');
      enqueueVM(vm);
      return false;
    }
    if (err && err.message === 'endpoint') {
      const fails = incEndpointFails();
      if (fails >= 3) {
        breakerPause(2 * 60 * 1000);
        pauseQueue(2 * 60 * 1000);
        if (getEndpointFails() === 3) toast('原生翻译接口连续失败，已暂停 2 分钟');
      }
    } else if (err && (err.retryable || err.message === 'rate')) {
      pauseQueue(err.message === 'rate' ? PAUSE_MS : 8000);
    }
    s.fail = sig;
    queueHooks.onSettled(vm);
    if (!vm.isConnected) return true;
    renderResult(vm, friendlyError(err), 'error', false);
    log('翻译失败', err && err.message === 'endpoint' ? 'HTTP ' + (err.status || '?') : (err && err.message) || err);
    return true;
  }
}
