import { AUTO_DWELL, MOD_KEYS, VIEWS, VIEW_LABEL, VM_SEL } from './constants.js';
import { commit, getConfig } from './config.js';
import { targetLang } from './api.js';
import { clearCache } from './cache.js';
import {
  commentText,
  commentVM,
  eachCommentVM,
  isReplyVM,
  isSettled,
  ownNode,
  peekCommentsRoot,
  resetCommentsRoot,
  resetTextMetrics,
  st,
  states,
} from './dom.js';
import { bumpEpoch, clearQueue, enqueueVM, runVM } from './queue.js';
import { copyOut, paintBox, removeBox, reveal, seekVideo } from './ui/box.js';
import { toast } from './ui/toast.js';
import { ensureToolbar, removeToolbar } from './ui/toolbar.js';
import { debounce, hash32, isSupportedPage } from './utils.js';

let hoverTimer = 0;
let hoverVM = null;
let autoObserver = null;
let autoGen = 0;

let mutObserver = null;
let activeListeners = false;
let scanTimer = 0;
const dirty = new Set();
const pendingVMs = new Set();
const pendingContainers = new Set();
let discover = false;

let triggerActions = {
  openPanel: () => {},
};

export function setTriggerActions(actions) {
  Object.assign(triggerActions, actions);
}

function modHeld(e) {
  const m = getConfig().modifier;
  return (m === 'alt' && e.altKey) || (m === 'ctrl' && e.ctrlKey) || (m === 'shift' && e.shiftKey);
}

function isEditable(el) {
  if (!el || !el.closest) return false;
  return !!el.closest('input, textarea, [contenteditable="true"], [role="textbox"]');
}

function onMouseOver(e) {
  const cfg = getConfig();
  if (!cfg.hover || cfg.mode === 'original') return;
  const t = e.target;
  if (!t || !t.closest) return;
  const rootEl = peekCommentsRoot();
  if (rootEl && !rootEl.contains(t)) return;
  const vm = commentVM(t);
  if (!vm || vm === hoverVM || isEditable(t)) return;
  hoverVM = vm;
  clearTimeout(hoverTimer);
  hoverTimer = 0;
  if (isSettled(vm)) return;
  if (cfg.modifier !== 'none') {
    if (modHeld(e)) enqueueVM(vm, null, 'hover');
    return;
  }
  const delay = cfg.hoverDelay <= 0 ? 0 : cfg.hoverDelay;
  hoverTimer = setTimeout(() => {
    hoverTimer = 0;
    if (vm.isConnected && hoverVM === vm) enqueueVM(vm, null, 'hover');
  }, delay);
}

// 只在真正离开这条评论时才取消，鼠标在评论内部子元素间移动不会重置延迟计时
function onMouseOut(e) {
  if (!hoverVM) return;
  const to = e.relatedTarget;
  if (to && to.nodeType === 1 && hoverVM.contains(to)) return;
  hoverVM = null;
  clearTimeout(hoverTimer);
  hoverTimer = 0;
}

function onScroll() {
  if (hoverTimer || hoverVM) {
    clearTimeout(hoverTimer);
    hoverTimer = 0;
    hoverVM = null;
  }
}

export function toggleMode() {
  const next = VIEWS[(VIEWS.indexOf(getConfig().mode) + 1) % VIEWS.length];
  commit({ mode: next });
  toast('显示方式：' + VIEW_LABEL[next]);
}

export function toggleAuto() {
  const next = !getConfig().autoTranslate;
  commit({ autoTranslate: next });
  toast(next ? '已开启自动翻译' : '已关闭自动翻译');
}

export function translateVisible() {
  let n = 0;
  eachCommentVM((vm) => {
    if (isSettled(vm)) return;
    const r = vm.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    enqueueVM(vm, Math.abs(r.top + r.height / 2 - innerHeight / 2), 'manual');
    n++;
  });
  toast(n ? '正在翻译 ' + n + ' 条评论' : '可视评论都已翻译');
}

export const SHORTCUTS = [
  ['KeyS', 'S', '设置', () => triggerActions.openPanel()],
  ['KeyT', 'T', '切换显示', toggleMode],
  ['KeyA', 'A', '翻译可视', translateVisible],
  ['KeyP', 'P', '自动翻译', toggleAuto],
  ['KeyC', 'C', '清缓存', () => { clearCache(); toast('已清空译文缓存'); }],
];

// 用 e.code 而不是 e.key：macOS 上 Option+Shift+字母会产出特殊字符，e.key 对不上
export function onKeyDown(e) {
  const cfg = getConfig();
  // 悬停在评论上时按下修饰键 → 立刻翻译
  if (MOD_KEYS[e.code] && MOD_KEYS[e.code] === cfg.modifier && !e.repeat && hoverVM && cfg.hover && cfg.mode !== 'original' && !isSettled(hoverVM)) {
    clearTimeout(hoverTimer);
    hoverTimer = 0;
    enqueueVM(hoverVM, null, 'hover');
  }
  if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || isEditable(e.target)) return;
  const hit = SHORTCUTS.find((s) => s[0] === e.code);
  if (!hit) return;
  e.preventDefault();
  hit[3]();
}

function onClick(e) {
  const t = e.target;
  if (!t || !t.closest) return;

  const more = t.closest('.ytn-more');
  if (more) {
    e.preventDefault();
    e.stopPropagation();
    const box = more.closest('.ytn-box');
    if (box) {
      const collapsed = box.classList.toggle('is-collapsed');
      more.textContent = collapsed ? '展开' : '收起';
    }
    return;
  }

  const ts = t.closest('.ytn-timestamp');
  if (ts) {
    e.preventDefault();
    e.stopPropagation();
    const sec = Number(ts.dataset.sec);
    if (isFinite(sec)) seekVideo(sec);
    return;
  }

  const ctl = t.closest('.ytn-tab, .ytn-retry, .ytn-copy');
  if (ctl) {
    const box = ctl.closest('.ytn-box');
    if (!box) return;
    e.stopPropagation();
    e.preventDefault();
    const vm = box.closest(VM_SEL);
    if (ctl.classList.contains('ytn-tab')) {
      const v = ctl.dataset.view;
      if (vm) st(vm).view = v; // 单条评论的临时视图，下次全局切换时被覆盖
      paintBox(box, v);
      if (v !== 'original') reveal(box, true);
    } else if (ctl.classList.contains('ytn-retry')) {
      if (vm) {
        const s = st(vm);
        s.done = s.same = s.fail = '';
        runVM(vm, true, 'manual');
      }
    } else {
      copyOut(box, ctl);
    }
    return;
  }

  const ytMore = t.closest('#expander #more, tp-yt-paper-button#more');
  if (ytMore) {
    const vm = commentVM(ytMore);
    const box = vm && vm.querySelector('.ytn-box.is-collapsed');
    if (box) {
      box.classList.remove('is-collapsed');
      const moreBtn = box.querySelector('.ytn-more');
      if (moreBtn) moreBtn.textContent = '收起';
    }
  }

  if (!getConfig().takeoverNative) return;
  const btn = t.closest('ytd-tri-state-button-view-model.translate-button, .translate-button');
  if (!btn) return;
  const vm = commentVM(btn);
  if (!vm) return;
  e.stopPropagation();
  e.preventDefault();
  const s = st(vm);
  s.done = s.same = s.fail = '';
  runVM(vm, true, 'manual');
}

/* ── 滚动自动翻译 ── */

function autoEnabled() {
  const cfg = getConfig();
  return !!cfg.autoTranslate && cfg.mode !== 'original' && typeof IntersectionObserver === 'function';
}

export function observeAuto(vm) {
  if (!autoObserver) return;
  const s = st(vm);
  if (s.obsGen === autoGen) return;
  if (isSettled(vm)) return;
  if (!getConfig().translateReplies && isReplyVM(vm)) { s.obsGen = autoGen; return; }
  s.obsGen = autoGen;
  try { autoObserver.observe(vm); } catch (e) { /* ignore */ }
}

export function unobserveAuto(vm) {
  if (!autoObserver || !vm) return;
  try { autoObserver.unobserve(vm); } catch (e) { /* ignore */ }
}

function onAutoEntries(entries) {
  for (const en of entries) {
    const vm = en.target;
    const s = st(vm);
    const rect = en.boundingClientRect || { top: 0, bottom: 0, height: 0 };
    s.visible = !!(en.isIntersecting && (en.intersectionRatio >= 0.3 || rect.height > innerHeight * 0.35));
    s.dist = Math.abs((rect.top + rect.bottom) / 2 - innerHeight / 2);
    if (!s.visible) {
      clearTimeout(s.dwell);
      continue;
    }
    if (isSettled(vm)) {
      unobserveAuto(vm);
      continue;
    }
    clearTimeout(s.dwell);
    s.dwell = setTimeout(() => {
      s.dwell = 0;
      const cfg = getConfig();
      if (!cfg.autoTranslate || cfg.mode === 'original' || !vm.isConnected || !s.visible || isSettled(vm)) return;
      enqueueVM(vm, s.dist, 'auto');
    }, AUTO_DWELL);
  }
}

function teardownAuto() {
  if (autoObserver) { autoObserver.disconnect(); autoObserver = null; }
  autoGen++;
}

// 只在初始化/导航/开关变化时重建；新加载的评论走增量观察
export function buildAutoWatch() {
  teardownAuto();
  if (!autoEnabled() || !isSupportedPage()) return;
  autoObserver = new IntersectionObserver(onAutoEntries, { rootMargin: '-8% 0px -6% 0px', threshold: [0, 0.3, 0.6] });
  eachCommentVM((vm) => observeAuto(vm));
}

export function primeAuto() {
  if (!autoObserver) return;
  eachCommentVM((vm) => observeAuto(vm));
}

export function resetAll() {
  bumpEpoch();
  hoverVM = null;
  clearTimeout(hoverTimer);
  hoverTimer = 0;
  clearTimeout(scanTimer);
  scanTimer = 0;
  dirty.clear();
  pendingVMs.clear();
  pendingContainers.clear();
  discover = false;
  resetCommentsRoot();
  resetTextMetrics();
  clearQueue();
  for (const vm of document.querySelectorAll(VM_SEL)) {
    const s = states.get(vm);
    if (s && s.dwell) clearTimeout(s.dwell);
    states.delete(vm);
    if (!ownNode(vm)) removeBox(vm);
  }
  buildAutoWatch();
}

/* ── 变更监听（按 m.target 过滤 + 增量发现） ── */

let toolbarCheck = false;

function inComments(node) {
  return !!(node && node.closest && node.closest('ytd-comments'));
}

function onMutations(muts) {
  const rootEl = peekCommentsRoot();
  let found = 0;
  for (let i = 0; i < muts.length; i++) {
    const m = muts[i];
    const added = m.addedNodes;
    if (!added || !added.length) continue;
    const tgt = m.target;
    if (!tgt || tgt.nodeType !== 1 || ownNode(tgt)) continue;
    if (rootEl && !rootEl.contains(tgt)) continue;

    const tgtVM = tgt.localName === VM_SEL ? tgt : tgt.closest(VM_SEL);
    if (tgtVM) {
      if (!ownNode(tgtVM) && isSettled(tgtVM)) {
        dirty.add(tgtVM);
        found++;
      }
      continue;
    }

    const tgtInComments = rootEl ? true : inComments(tgt);
    for (let j = 0; j < added.length; j++) {
      const n = added[j];
      if (!n || n.nodeType !== 1 || ownNode(n)) continue;
      if (n.localName === VM_SEL) {
        if (autoObserver) pendingVMs.add(n);
        found++;
        continue;
      }
      if (!tgtInComments && !inComments(n)) continue;
      toolbarCheck = true;
      if (autoObserver) {
        if (n.querySelector) pendingContainers.add(n);
        else discover = true;
      }
      found++;
    }
  }
  if (found && !scanTimer) scanTimer = setTimeout(flushMutations, 120);
}

function flushMutations() {
  scanTimer = 0;
  if (toolbarCheck) {
    toolbarCheck = false;
    ensureToolbar();
  }
  if (dirty.size) {
    const list = Array.from(dirty);
    dirty.clear();
    const lang = targetLang();
    for (const vm of list) {
      if (!vm.isConnected) continue;
      const s = states.get(vm);
      if (!s || !s.sig) continue;
      // 评论文本被 YouTube 换掉（编辑、复用节点）→ 作废旧译文并重新开放观察
      if (s.sig !== hash32(commentText(vm)) + '|' + lang) {
        removeBox(vm);
        s.done = s.same = s.fail = '';
        s.sig = '';
        s.view = null;
        s.obsGen = -1;
        observeAuto(vm);
      }
    }
  }
  if (!autoObserver) {
    pendingVMs.clear();
    pendingContainers.clear();
    discover = false;
    return;
  }
  if (discover) {
    discover = false;
    pendingVMs.clear();
    pendingContainers.clear();
    primeAuto();
    return;
  }
  if (pendingVMs.size) {
    for (const vm of pendingVMs) if (vm.isConnected && !ownNode(vm)) observeAuto(vm);
    pendingVMs.clear();
  }
  if (pendingContainers.size) {
    for (const box of pendingContainers) {
      if (!box.isConnected || ownNode(box)) continue;
      for (const vm of box.querySelectorAll(VM_SEL)) {
        if (!ownNode(vm)) observeAuto(vm);
      }
    }
    pendingContainers.clear();
  }
}

export const primeSoon = debounce(() => {
  if (!isSupportedPage()) return;
  primeAuto();
  ensureToolbar();
}, 1200);

export function syncPageActive() {
  const onSupported = isSupportedPage();
  if (onSupported) {
    if (!mutObserver) {
      mutObserver = new MutationObserver(onMutations);
      mutObserver.observe(document.body, { childList: true, subtree: true });
    }
    if (!activeListeners) {
      activeListeners = true;
      document.addEventListener('mouseover', onMouseOver, { passive: true });
      document.addEventListener('mouseout', onMouseOut, { passive: true });
      document.addEventListener('scroll', onScroll, { passive: true });
      document.addEventListener('click', onClick, true);
    }
    buildAutoWatch();
    ensureToolbar();
  } else {
    if (mutObserver) { mutObserver.disconnect(); mutObserver = null; }
    if (activeListeners) {
      activeListeners = false;
      document.removeEventListener('mouseover', onMouseOver, { passive: true });
      document.removeEventListener('mouseout', onMouseOut, { passive: true });
      document.removeEventListener('scroll', onScroll, { passive: true });
      document.removeEventListener('click', onClick, true);
    }
    teardownAuto();
    removeToolbar();
  }
}
