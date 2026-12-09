import { CACHE_LIMIT, DEFAULTS, IS_MAC, LANGS, VERSION, VIEW_LABEL, VIEWS } from '../constants.js';
import { commit, getConfig } from '../config.js';
import { pageClient } from '../api.js';
import { cacheSize, clearCache, flushCacheNow, loadCache, markCacheDirty } from '../cache.js';
import { h, icon } from '../utils.js';
import { buildBox, motionMs, paintBox } from './box.js';
import { buildSeg, buildSwitch } from './controls.js';
import { toast } from './toast.js';

let panelRefresh = null;
let panelActions = {
  translateVisible: () => {},
  shortcuts: [],
  applyConfigDom: () => {},
};

export function setPanelActions(actions) {
  Object.assign(panelActions, actions);
}

export function refreshPanel() {
  if (panelRefresh) panelRefresh();
}

function panelRow(label, control, hint, extra) {
  if (control && control.getAttribute && !control.getAttribute('aria-label') && /switch|radiogroup/.test(control.getAttribute('role') || '')) {
    control.setAttribute('aria-label', label);
  }
  return h('div', { class: 'ytn-row' }, [
    h('div', { class: 'ytn-row-text' }, [
      h('div', { class: 'ytn-row-name' }, extra ? [h('span', { text: label }), extra] : h('span', { text: label })),
      hint ? h('div', { class: 'ytn-hint', text: hint }) : null,
    ]),
    h('div', { class: 'ytn-row-ctl' }, control),
  ]);
}

const panelSec = (t) => h('div', { class: 'ytn-sec', text: t });

// 预览里放一条“真实评论”，所见即所得
export function buildPreview() {
  const box = buildBox();
  const out = '这首歌永远不会过时，2019 年我还用它骗了全班同学。';
  box.querySelector('.ytn-text').textContent = out;
  box.__ytnOut = out;
  box.dataset.state = 'done';
  box.style.setProperty('--ytn-fs', '14px');
  box.style.setProperty('--ytn-lh', '20px');
  const main = h('div', { class: 'ytn-pv-main' }, [
    h('div', { class: 'ytn-pv-meta' }, [h('b', { text: '@rickfan' }), h('span', { text: '  2 天前' })]),
    h('div', { class: 'ytn-pv-src', text: 'This song never gets old, still rickrolled my whole class in 2019.' }),
    box,
  ]);
  const el = h('div', { class: 'ytn-preview' }, [h('div', { class: 'ytn-pv-avatar', text: 'R' }), main]);
  paintBox(box, getConfig().mode);
  return { el, refresh: () => paintBox(box, getConfig().mode) };
}

export function openPanel() {
  if (document.querySelector('.ytn-overlay')) return;
  const lastFocus = document.activeElement;
  let closing = false;
  let cur = 0;

  const cfg = getConfig();
  const overlay = h('div', { class: 'ytn-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ytn-title' });
  const panel = h('div', { class: 'ytn-panel' });
  const closeBtn = h('button', { class: 'ytn-icon-btn ytn-close', type: 'button', 'aria-label': '关闭' }, icon('close', 22));
  closeBtn.addEventListener('click', close);
  const head = h('div', { class: 'ytn-head' }, [h('div', { class: 'ytn-title', id: 'ytn-title', text: 'YouTube 评论区翻译' }), closeBtn]);

  const pages = [0, 1, 2].map((i) => h('div', { class: 'ytn-page', id: 'ytn-page-' + i, role: 'tabpanel', 'aria-labelledby': 'ytn-ptab-' + i }));
  const ind = h('span', { class: 'ytn-ptab-ind' });
  const tabBtns = ['外观', '触发', '行为'].map((name, i) =>
    h('button', { class: 'ytn-ptab', id: 'ytn-ptab-' + i, type: 'button', role: 'tab', 'aria-controls': 'ytn-page-' + i, text: name, onclick: () => selectTab(i) })
  );
  const tabs = h('div', { class: 'ytn-ptabs', role: 'tablist' }, [...tabBtns, ind]);
  const body = h('div', { class: 'ytn-pbody' });

  function placeInd() {
    const b = tabBtns[cur];
    if (!b || !b.offsetWidth) return;
    ind.style.setProperty('--ytn-ix', b.offsetLeft + 'px');
    ind.style.setProperty('--ytn-iw', b.offsetWidth + 'px');
  }
  function selectTab(i) {
    cur = i;
    tabBtns.forEach((b, k) => {
      b.classList.toggle('is-on', k === i);
      b.setAttribute('aria-selected', k === i ? 'true' : 'false');
      b.tabIndex = k === i ? 0 : -1;
    });
    pages.forEach((p, k) => p.classList.toggle('is-on', k === i));
    body.scrollTop = 0;
    placeInd();
  }
  tabs.addEventListener('keydown', (e) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (cur + 1) % tabBtns.length;
    else if (e.key === 'ArrowLeft') next = (cur - 1 + tabBtns.length) % tabBtns.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabBtns.length - 1;
    if (next < 0) return;
    e.preventDefault();
    selectTab(next);
    tabBtns[next].focus();
  });

  // 外观页
  const pv = buildPreview();
  const modeSeg = buildSeg(VIEWS.map((v) => [v, VIEW_LABEL[v]]), cfg.mode, (v) => commit({ mode: v }));
  const styleSeg = buildSeg([['soft', '柔和卡片'], ['outline', '细描边'], ['plain', '无框']], cfg.style, (v) => commit({ style: v }));
  const motionSeg = buildSeg([['off', '关闭'], ['medium', '适中'], ['full', '丰富']], cfg.motion, (v) => commit({ motion: v }));
  const toolbarSw = buildSwitch(cfg.showToolbar, (v) => commit({ showToolbar: v }));
  const takeoverSw = buildSwitch(cfg.takeoverNative, (v) => { commit({ takeoverNative: v }); toast(v ? '已隐藏原生翻译按钮' : '已恢复原生翻译按钮'); });

  pages[0].append(
    pv.el,
    panelSec('评论里的译文'),
    panelRow('显示方式', modeSeg, '双语：原文在上、译文在下。也可以在每条译文下单独切换'),
    panelRow('外观风格', styleSeg),
    panelRow('动画', motionSeg, '系统开启「减少动态效果」时自动关闭'),
    panelSec('评论区'),
    panelRow('显示评论区工具栏', toolbarSw, '在评论标题下放置自动翻译、翻译可视、显示方式和设置入口'),
    panelRow('隐藏原生「翻译成…」按钮', takeoverSw, '开启后评论区只保留脚本的译文框'),
  );

  // 触发页
  const hoverSw = buildSwitch(cfg.hover, (v) => commit({ hover: v }));
  const modSeg = buildSeg([['none', '无'], ['alt', IS_MAC ? '⌥ Option' : 'Alt'], ['ctrl', 'Ctrl'], ['shift', 'Shift']], cfg.modifier, (v) => commit({ modifier: v }));
  const delayRange = h('input', { class: 'ytn-range', type: 'range', min: '0', max: '1000', step: '20', value: String(Math.min(cfg.hoverDelay, 1000)), 'aria-label': '悬停延迟' });
  const delayOut = h('span', { class: 'ytn-num', text: cfg.hoverDelay + ' ms' });
  const paintRange = () => delayRange.style.setProperty('--p', (Number(delayRange.value) / 10) + '%');
  paintRange();
  delayRange.addEventListener('input', () => { delayOut.textContent = delayRange.value + ' ms'; paintRange(); });
  delayRange.addEventListener('change', () => commit({ hoverDelay: Number(delayRange.value) }));
  const autoSw = buildSwitch(cfg.autoTranslate, (v) => commit({ autoTranslate: v }));

  const modRow = panelRow('悬停防误触修饰键', modSeg, '选「无」时按悬停延迟触发；选定按键后仅按住该键悬停（或悬停时按下）才翻译');
  const delayRow = panelRow('悬停延迟', delayRange, '0 ms 表示鼠标进入就翻译', delayOut);

  pages[1].append(
    panelSec('悬停翻译'),
    panelRow('启用悬停翻译', hoverSw, '鼠标停在评论上即翻译'),
    modRow,
    delayRow,
    panelSec('滚动自动翻译'),
    panelRow('自动翻译可视评论', autoSw, '评论在屏幕中停留片刻后自动翻译'),
  );

  // 行为页
  loadCache();
  const langSel = h('select', { class: 'ytn-select', 'aria-label': '目标语言' });
  for (const [v, label] of LANGS) langSel.appendChild(h('option', { value: v, text: label }));
  langSel.value = cfg.targetLang;
  const langRow = panelRow('目标语言', h('span', { class: 'ytn-select-wrap' }, langSel), '');
  const langHint = langRow.querySelector('.ytn-hint') || h('div', { class: 'ytn-hint' });
  if (!langHint.parentNode) langRow.querySelector('.ytn-row-text').appendChild(langHint);
  const paintLangHint = () => {
    const c = getConfig();
    langHint.textContent = c.targetLang === 'auto' ? '当前跟随网页语言：' + pageClient().hl : '固定语言，不受网页界面语言影响';
  };
  paintLangHint();
  langSel.addEventListener('change', () => { commit({ targetLang: langSel.value }); paintLangHint(); });

  const skipSameSw = buildSwitch(cfg.skipSame, (v) => commit({ skipSame: v }));
  const repliesSw = buildSwitch(cfg.translateReplies, (v) => commit({ translateReplies: v }));
  const persistSw = buildSwitch(cfg.persistCache, (v) => { commit({ persistCache: v }); if (v) { markCacheDirty(); flushCacheNow(); } });
  const cntEl = h('span', { class: 'ytn-static', text: cacheSize() + ' 条' });

  pages[2].append(
    panelSec('翻译'),
    langRow,
    panelRow('跳过同语言评论', skipSameSw, '评论已经是目标语言时不显示译文框'),
    panelRow('同时翻译回复', repliesSw, '关闭后仅翻译主评论，对悬停、自动与批量翻译均生效'),
    panelSec('缓存'),
    panelRow('持久化译文缓存', persistSw, '缓存保留 3 天，最多 ' + CACHE_LIMIT + ' 条'),
    panelRow('本地缓存条目', cntEl),
    h('div', { class: 'ytn-actions' }, [
      h('button', { class: 'ytn-btn is-primary', type: 'button', text: '翻译可视评论', onclick: () => { close(); panelActions.translateVisible(); } }),
      h('button', { class: 'ytn-btn', type: 'button', text: '清空缓存', onclick: () => { clearCache(); cntEl.textContent = '0 条'; toast('已清空译文缓存'); } }),
      h('button', { class: 'ytn-btn', type: 'button', text: '恢复默认设置', onclick: () => { commit(Object.assign({}, DEFAULTS)); toast('已恢复默认设置'); } }),
    ]),
  );

  function syncPanelControls() {
    const c = getConfig();
    pv.refresh();
    modeSeg.ytnSet(c.mode);
    styleSeg.ytnSet(c.style);
    motionSeg.ytnSet(c.motion);
    toolbarSw.ytnSet(c.showToolbar);
    takeoverSw.ytnSet(c.takeoverNative);
    hoverSw.ytnSet(c.hover);
    modSeg.ytnSet(c.modifier);
    delayRange.value = String(Math.min(c.hoverDelay, 1000));
    delayOut.textContent = c.hoverDelay + ' ms';
    paintRange();
    autoSw.ytnSet(c.autoTranslate);
    langSel.value = c.targetLang;
    paintLangHint();
    skipSameSw.ytnSet(c.skipSame);
    repliesSw.ytnSet(c.translateReplies);
    persistSw.ytnSet(c.persistCache);
    cntEl.textContent = cacheSize() + ' 条';

    const noHover = !c.hover;
    const modNeedsKey = c.modifier !== 'none';
    modRow.classList.toggle('is-disabled', noHover);
    modSeg.ytnSetDisabled(noHover);
    const delayOff = noHover || modNeedsKey;
    delayRow.classList.toggle('is-disabled', delayOff);
    delayRange.disabled = delayOff;
  }

  const footPrefix = IS_MAC ? '快捷键 ⌥ + Shift +' : '快捷键 Alt + Shift +';
  const foot = h('div', { class: 'ytn-foot' }, [h('span', { text: footPrefix })]);
  for (const s of panelActions.shortcuts) foot.appendChild(h('span', { class: 'ytn-kbd-item' }, [h('kbd', { class: 'ytn-kbd', text: s[1] }), h('span', { text: s[2] })]));
  foot.appendChild(h('span', { class: 'ytn-ver', text: 'v' + VERSION }));

  body.append(...pages);
  panel.append(head, tabs, body, foot);
  overlay.appendChild(panel);
  document.body.appendChild(overlay);
  selectTab(0);
  syncPanelControls();
  panelRefresh = syncPanelControls;
  panelActions.applyConfigDom();

  requestAnimationFrame(() => {
    overlay.classList.add('is-on');
    placeInd();
    requestAnimationFrame(() => ind.classList.add('is-ready'));
  });

  function close() {
    if (closing) return;
    closing = true;
    panelRefresh = null;
    overlay.classList.remove('is-on');
    setTimeout(() => overlay.remove(), motionMs() + 40);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', placeInd);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = Array.from(panel.querySelectorAll('button:not(:disabled), select:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')).filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener('wheel', (e) => {
    if (!body.contains(e.target)) e.preventDefault();
  }, { passive: false });
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', placeInd);
  closeBtn.focus();
}
