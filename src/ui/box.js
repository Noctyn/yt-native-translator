import { VIEW_LABEL, VIEWS, VM_SEL } from '../constants.js';
import { getConfig } from '../config.js';
import { getTextMetrics, isOrigCollapsed, states } from '../dom.js';
import { h, icon, setIcon } from '../utils.js';

const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function motionMs() {
  if (reducedMotion || getConfig().motion === 'off') return 0;
  return getConfig().motion === 'full' ? 260 : 160;
}

export function viewOf(vm) {
  const s = states.get(vm);
  return (s && s.view) || getConfig().mode;
}

export function buildBox() {
  const box = h('div', { class: 'ytn-box', 'data-state': 'idle', 'data-view': getConfig().mode, role: 'status', 'aria-live': 'polite' });
  const tabs = h('div', { class: 'ytn-tabs', role: 'group', 'aria-label': '显示方式' });
  for (const v of VIEWS) {
    tabs.appendChild(h('button', { class: 'ytn-tab', type: 'button', 'data-view': v, 'aria-pressed': 'false', text: VIEW_LABEL[v] }));
  }
  const note = h('div', { class: 'ytn-note' }, [
    h('span', { class: 'ytn-brand' }, [icon('globe', 14), h('span', { class: 'ytn-brand-text', text: 'Google 翻译' })]),
    h('button', { class: 'ytn-retry', type: 'button' }, [icon('retry', 14), h('span', { text: '重试' })]),
    tabs,
    h('button', { class: 'ytn-copy', type: 'button', 'aria-label': '复制译文', title: '复制译文' }, icon('copy', 14)),
  ]);
  const body = h('div', { class: 'ytn-body' }, [
    h('div', { class: 'ytn-skel', 'aria-hidden': 'true' }),
    h('div', { class: 'ytn-text' }),
    h('button', { class: 'ytn-more', type: 'button', text: '展开' }),
  ]);
  box.append(note, h('div', { class: 'ytn-body-wrap' }, body));
  return box;
}

function applyBoxMetrics(box, srcNode) {
  const m = getTextMetrics(srcNode);
  if (!m) return;
  if (m.fs) box.style.setProperty('--ytn-fs', m.fs);
  if (m.lh) box.style.setProperty('--ytn-lh', m.lh);
}

export function mountBox(vm, srcNode) {
  let box = vm.querySelector('.ytn-box');
  if (box) return box;
  box = buildBox();
  applyBoxMetrics(box, srcNode);
  const anchor = vm.querySelector('#expander') || srcNode || vm;
  (anchor.parentNode || vm).insertBefore(box, anchor.nextSibling);
  paintBox(box, viewOf(vm));
  return box;
}

// 只有译文真正就绪时才藏原文，加载中/出错时原文始终可见
export function syncSource(box) {
  const host = box.closest(VM_SEL) || box.closest('.ytn-pv-main');
  if (!host) return;
  host.classList.toggle('ytn-hide-source', box.dataset.view === 'translation' && box.dataset.state === 'done');
}

export function paintBox(box, view) {
  box.dataset.view = view;
  for (const t of box.querySelectorAll('.ytn-tab')) {
    const on = t.dataset.view === view;
    t.classList.toggle('is-on', on);
    t.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  syncSource(box);
}

export function setBoxSub(box, sub) {
  if (!box) return;
  const label = box.querySelector('.ytn-brand-text');
  if (sub === 'paused') {
    box.dataset.sub = 'paused';
    if (label) label.textContent = '暂停等待中…';
  } else {
    box.removeAttribute('data-sub');
    if (label) label.textContent = 'Google 翻译';
  }
}

export function setState(box, state) {
  box.dataset.state = state;
  box.setAttribute('aria-busy', state === 'loading' ? 'true' : 'false');
  if (state !== 'loading') setBoxSub(box, '');
  syncSource(box);
}

export function setSkeleton(box, n) {
  const sk = box.querySelector('.ytn-skel');
  if (!sk || sk.childElementCount === n) return;
  sk.textContent = '';
  for (let i = 0; i < n; i++) sk.appendChild(h('span', { class: 'ytn-skel-line' }));
}

// 译文出现/切换视图时的短促入场：只动 opacity + transform
export function reveal(box, fast) {
  const ms = motionMs();
  const el = box.querySelector('.ytn-body');
  if (!ms || !el || !el.animate) return;
  try {
    el.animate(
      [{ opacity: 0, transform: 'translateY(-3px)' }, { opacity: 1, transform: 'none' }],
      { duration: fast ? Math.round(ms * 0.7) : ms, easing: 'cubic-bezier(.2,0,0,1)' }
    );
  } catch (e) { /* ignore */ }
}

function getMoviePlayer() {
  try {
    const w = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || (typeof window !== 'undefined' ? window : null);
    if (w && w.document) {
      const mp = w.document.getElementById('movie_player');
      if (mp) return mp;
    }
  } catch (e) { /* ignore */ }
  return typeof document !== 'undefined' ? document.getElementById('movie_player') : null;
}

function getMainVideoDuration() {
  const mp = getMoviePlayer();
  if (mp && typeof mp.getDuration === 'function') {
    try {
      const d = Number(mp.getDuration());
      if (isFinite(d) && d > 0) return d;
    } catch (e) { /* ignore */ }
  }
  const v = document.querySelector('#movie_player video.html5-main-video, ytd-player video.html5-main-video, video');
  return v && isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
}

export function seekVideo(sec) {
  const mp = getMoviePlayer();
  if (mp && typeof mp.seekTo === 'function') {
    try {
      mp.seekTo(sec, true);
      if (typeof mp.playVideo === 'function') mp.playVideo();
      return;
    } catch (e) { /* fall through */ }
  }
  const video = document.querySelector('#movie_player video.html5-main-video, ytd-player video.html5-main-video, video');
  if (video) {
    video.currentTime = sec;
    try { video.play().catch(() => {}); } catch (e) { /* ignore */ }
  }
}

export function renderFormattedText(container, text) {
  container.textContent = '';
  const re = /\b(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)\b/g;
  const maxDur = getMainVideoDuration();
  let lastIndex = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    const rawTime = match[0];
    const hours = match[1] ? Number(match[1]) : 0;
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    const totalSeconds = hours * 3600 + minutes * 60 + seconds;
    if (maxDur > 0 && totalSeconds > maxDur) continue;
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const btn = h('button', {
      class: 'ytn-timestamp',
      type: 'button',
      'data-sec': String(totalSeconds),
      title: '跳转至 ' + rawTime,
      text: rawTime,
    });
    container.appendChild(btn);
    lastIndex = match.index + rawTime.length;
  }
  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

const collapseQueue = new Set();
let collapseRaf = 0;

function flushCollapseCheck() {
  collapseRaf = 0;
  const items = Array.from(collapseQueue);
  collapseQueue.clear();
  for (const box of items) {
    if (!box.isConnected || !box.classList.contains('is-collapsed')) continue;
    const target = box.querySelector('.ytn-text');
    if (!target || target.clientHeight <= 0) continue;
    if (target.scrollHeight <= target.clientHeight + 4) {
      box.classList.remove('is-collapsible', 'is-collapsed');
    }
  }
}

function scheduleCollapseCheck(box) {
  collapseQueue.add(box);
  if (!collapseRaf && typeof requestAnimationFrame === 'function') {
    collapseRaf = requestAnimationFrame(flushCollapseCheck);
  }
}

export function renderResult(vm, text, state, isAuto) {
  const box = vm.querySelector('.ytn-box');
  if (!box) return;
  const prev = box.dataset.state;
  const target = box.querySelector('.ytn-text');
  target.textContent = '';
  const moreBtn = box.querySelector('.ytn-more');
  if (state === 'error') {
    target.append(icon('alert', 16), h('span', { text: text || '' }));
    box.classList.remove('is-collapsible', 'is-collapsed');
  } else {
    const outText = text || '';
    renderFormattedText(target, outText);
    const maybeLongOut = outText.length >= 130 || outText.split('\n').length > 3;
    if (isAuto && isOrigCollapsed(vm) && maybeLongOut) {
      box.classList.add('is-collapsible', 'is-collapsed');
      if (moreBtn) moreBtn.textContent = '展开';
      scheduleCollapseCheck(box);
    } else {
      box.classList.remove('is-collapsible', 'is-collapsed');
    }
  }
  box.__ytnOut = state === 'done' ? (text || '') : '';
  setState(box, state);
  if (state === 'done' && prev === 'loading') reveal(box);
}

export function removeBox(vm) {
  const box = vm.querySelector('.ytn-box');
  if (box) box.remove();
  vm.classList.remove('ytn-hide-source');
}

// 全局显示方式变化：清掉单条评论的临时覆盖，统一重绘
export function refreshViews() {
  const mode = getConfig().mode;
  for (const vm of document.querySelectorAll(VM_SEL)) {
    const s = states.get(vm);
    if (s) s.view = null;
    const box = vm.querySelector('.ytn-box');
    if (box) paintBox(box, mode);
  }
}

export function friendlyError(err) {
  const m = String((err && err.message) || err || '');
  if (m === 'paused') return '翻译暂时暂停，稍后自动恢复';
  if (m === 'auth') return '登录状态失效，请刷新页面后重试';
  if (m === 'rate') return '请求过于频繁，稍后自动继续';
  if (m === 'endpoint') return '原生翻译接口暂时不可用，点「重试」或稍后自动恢复';
  if (m === 'empty') return '没有可用译文';
  if (m === 'timeout' || /abort/i.test(m)) return '请求超时，点「重试」再试一次';
  if (m === 'network' || /Failed to fetch|NetworkError/i.test(m)) return '网络请求失败，请检查网络后重试';
  return '翻译失败，点「重试」再试一次';
}

function legacyCopy(text) {
  const ta = h('textarea', { readonly: true, style: 'position:fixed;top:-100px;opacity:0;pointer-events:none' });
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
  ta.remove();
  return ok;
}

export async function copyOut(box, btn) {
  const text = box.__ytnOut || '';
  if (!text) return;
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (e) {
    ok = legacyCopy(text);
  }
  setIcon(btn, ok ? 'check' : 'alert', 14);
  btn.classList.toggle('is-ok', ok);
  clearTimeout(btn.__ytnT);
  btn.__ytnT = setTimeout(() => { setIcon(btn, 'copy', 14); btn.classList.remove('is-ok'); }, 1400);
}
