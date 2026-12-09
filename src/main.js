import { CONFIG_KEY, VERSION } from './constants.js';
import { applyRemoteConfig, getConfig, sanitize, setConfigListener } from './config.js';
import { pageClient, targetLang } from './api.js';
import { clearCache, flushCacheNow } from './cache.js';
import { isQueuePaused, pump, resetBreaker, setQueueHooks } from './queue.js';
import {
  SHORTCUTS,
  buildAutoWatch,
  onKeyDown,
  primeSoon,
  resetAll,
  setTriggerActions,
  syncPageActive,
  toggleAuto,
  toggleMode,
  translateVisible,
  unobserveAuto,
} from './triggers.js';
import { refreshViews } from './ui/box.js';
import { openPanel, refreshPanel, setPanelActions } from './ui/panel.js';
import { toast } from './ui/toast.js';
import { ensureToolbar, setToolbarActions, syncToolbar } from './ui/toolbar.js';
import { h, isSupportedPage, log } from './utils.js';

const STYLE_CSS = typeof __YTN_STYLE_CSS__ !== 'undefined' ? __YTN_STYLE_CSS__ : '';
let cssMode = null;

function injectCss(css) {
  try {
    if (typeof GM_addStyle === 'function') { GM_addStyle(css); return 'gm'; }
  } catch (e) { /* fall through */ }
  try {
    if (typeof CSSStyleSheet === 'function' && CSSStyleSheet.prototype.replaceSync) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = document.adoptedStyleSheets.concat(sheet);
      return 'adopted';
    }
  } catch (e) { /* fall through */ }
  try {
    const el = h('style', { type: 'text/css' });
    el.textContent = css;
    document.head.appendChild(el);
    return 'style-tag';
  } catch (e) {
    log('样式注入失败', e);
    return 'failed';
  }
}

function injectStyle() {
  if (cssMode) return;
  cssMode = injectCss(STYLE_CSS);
}

const reducedMotionRoot = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function applyConfigDom() {
  const root = document.documentElement;
  const cfg = getConfig();
  root.setAttribute('data-ytn-style', cfg.style);
  root.setAttribute('data-ytn-motion', reducedMotionRoot ? 'off' : cfg.motion);
  if (cfg.takeoverNative) root.setAttribute('data-ytn-hide-native', '1');
  else root.removeAttribute('data-ytn-hide-native');
}

// 配置变化后的统一落点（本页 commit 与跨标签页同步共用）
function onConfigChanged(prev) {
  const cfg = getConfig();
  applyConfigDom();
  if (prev.mode !== cfg.mode) refreshViews();
  if (prev.targetLang !== cfg.targetLang || prev.skipSame !== cfg.skipSame) resetAll();
  else if (
    prev.autoTranslate !== cfg.autoTranslate ||
    prev.translateReplies !== cfg.translateReplies ||
    (prev.mode === 'original') !== (cfg.mode === 'original')
  ) buildAutoWatch();
  if (isSupportedPage()) ensureToolbar();
  syncToolbar();
  refreshPanel();
}

function onNavigate() {
  resetAll();
  syncPageActive();
  if (isSupportedPage()) setTimeout(ensureToolbar, 900);
}

function init() {
  const root = document.documentElement;
  if (root.hasAttribute('data-ytn-loaded')) return;
  root.setAttribute('data-ytn-loaded', '1');

  setConfigListener(onConfigChanged);
  setQueueHooks({
    onSettled: (vm) => unobserveAuto(vm),
    onBreakerChange: () => syncToolbar(),
  });
  setTriggerActions({ openPanel });
  setToolbarActions({
    toggleAuto,
    translateVisible,
    openPanel,
    onResume: () => { resetBreaker(); toast('已恢复翻译队列'); },
    isPaused: () => isQueuePaused(),
  });
  setPanelActions({
    translateVisible,
    shortcuts: SHORTCUTS,
    applyConfigDom,
  });

  injectStyle();
  applyConfigDom();

  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('yt-navigate-finish', onNavigate);
  window.addEventListener('yt-page-data-updated', primeSoon);
  window.addEventListener('pagehide', flushCacheNow);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushCacheNow();
    else pump();
  });

  syncPageActive();

  if (typeof GM_addValueChangeListener === 'function') {
    try {
      // 其他标签页改了设置 → 本页同步（本页自己的写入已经由 commit 处理）
      GM_addValueChangeListener(CONFIG_KEY, (k, o, nv, remote) => {
        if (!remote) return;
        applyRemoteConfig(sanitize(nv));
      });
    } catch (e) { /* ignore */ }
  }
  if (typeof GM_registerMenuCommand === 'function') {
    try {
      GM_registerMenuCommand('YouTube 评论翻译设置', () => openPanel());
      GM_registerMenuCommand('切换显示方式（译文/双语/原文）', toggleMode);
      GM_registerMenuCommand('翻译全部可视评论', translateVisible);
      GM_registerMenuCommand('开关自动翻译', toggleAuto);
      GM_registerMenuCommand('清空译文缓存', () => { clearCache(); toast('已清空译文缓存'); });
    } catch (e) { log('菜单注册失败', e); }
  }
  log('已就绪 v' + VERSION + ' · 目标语言', targetLang(), '· 客户端', pageClient().clientVersion);
}

const boot = () => {
  if (document.body) init();
  else setTimeout(boot, 200);
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
