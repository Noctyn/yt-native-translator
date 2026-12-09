import { IS_MAC, VIEW_LABEL, VIEWS } from '../constants.js';
import { commit, getConfig } from '../config.js';
import { commentsRoot } from '../dom.js';
import { h, icon } from '../utils.js';
import { buildSeg } from './controls.js';

let toolbar = null;
let toolbarActions = {
  toggleAuto: () => {},
  translateVisible: () => {},
  openPanel: () => {},
  onResume: () => {},
  isPaused: () => false,
};

export function setToolbarActions(actions) {
  Object.assign(toolbarActions, actions);
}

export function buildToolbar() {
  const modLabel = IS_MAC ? '⌥+Shift+' : 'Alt+Shift+';
  const autoBtn = h('button', {
    class: 'ytn-chip', type: 'button', 'aria-pressed': 'false',
    title: '滚动时自动翻译可视评论（' + modLabel + 'P）',
    onclick: () => toolbarActions.toggleAuto(),
  }, [icon('globe', 18), h('span', { text: '自动翻译' })]);

  const visBtn = h('button', {
    class: 'ytn-chip', type: 'button',
    title: '翻译当前可视评论（' + modLabel + 'A）',
    onclick: () => toolbarActions.translateVisible(),
  }, [icon('scan', 16), h('span', { text: '翻译可视' })]);

  const seg = buildSeg(VIEWS.map((v) => [v, VIEW_LABEL[v]]), getConfig().mode, (v) => commit({ mode: v }));
  seg.setAttribute('aria-label', '评论显示方式');
  seg.setAttribute('title', '评论显示方式（' + modLabel + 'T）');

  const statusBtn = h('button', {
    class: 'ytn-status', type: 'button', hidden: true,
    title: '点击立即解除暂停并继续翻译',
    onclick: () => toolbarActions.onResume(),
  }, [icon('alert', 14), h('span', { text: '已暂停 · 点击恢复' })]);

  const gear = h('button', {
    class: 'ytn-icon-btn', type: 'button', 'aria-label': '翻译设置',
    title: '翻译设置（' + modLabel + 'S）',
    onclick: () => toolbarActions.openPanel(),
  }, icon('tune', 20));

  const bar = h('div', { class: 'ytn-toolbar', role: 'toolbar', 'aria-label': '评论翻译' }, [autoBtn, visBtn, seg, statusBtn, gear]);
  bar.__ytn = { autoBtn, visBtn, seg, statusBtn };
  return bar;
}

export function syncToolbar() {
  if (!toolbar) return;
  const cfg = getConfig();
  const { autoBtn, seg, statusBtn } = toolbar.__ytn;
  autoBtn.classList.toggle('is-on', cfg.autoTranslate);
  autoBtn.setAttribute('aria-pressed', cfg.autoTranslate ? 'true' : 'false');
  seg.ytnSet(cfg.mode);
  const paused = !!toolbarActions.isPaused();
  statusBtn.hidden = !paused;
}

export function removeToolbar() {
  if (toolbar) {
    toolbar.remove();
    toolbar = null;
  }
}

export function ensureToolbar() {
  if (!getConfig().showToolbar) {
    removeToolbar();
    return;
  }
  const host = commentsRoot();
  if (!host) return;
  const header = host.querySelector('ytd-comments-header-renderer');
  if (!header) return;
  const title = header.querySelector('#title');
  const parent = title ? title.parentNode : header;
  if (toolbar && toolbar.isConnected && toolbar.parentNode === parent) {
    syncToolbar();
    return;
  }
  if (!toolbar) toolbar = buildToolbar();
  if (title) title.after(toolbar);
  else header.appendChild(toolbar);
  syncToolbar();
}
