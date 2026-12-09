import { OWN_SEL, TEXT_SEL, VM_SEL } from './constants.js';
import { getConfig } from './config.js';
import { hash32 } from './utils.js';

export const states = new WeakMap();

export function st(vm) {
  let s = states.get(vm);
  if (!s) {
    s = { sig: '', done: '', same: '', fail: '', queued: false, dist: Infinity, defers: 0, visible: false, dwell: 0, obsGen: -1, view: null, trigger: 'manual' };
    states.set(vm, s);
  }
  return s;
}

export function isSettled(vm) {
  const s = states.get(vm);
  return !!(s && (s.done || s.same || s.fail));
}

export function ownNode(el) {
  return !!(el && el.closest && el.closest(OWN_SEL));
}

export function commentVM(el) {
  const vm = el && el.closest ? el.closest(VM_SEL) : null;
  if (!vm || ownNode(vm)) return null;
  return vm;
}

export function textNodeOf(vm) {
  return vm.querySelector(':scope #content-text') || vm.querySelector(TEXT_SEL);
}

export function commentIdOf(vm, text) {
  for (const a of vm.querySelectorAll('a[href]')) {
    const m = /(?:\?|&)lc=([^&]+)/.exec(a.getAttribute('href') || '');
    if (m) {
      try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    }
  }
  return 'k' + hash32(String(text).slice(0, 120));
}

export function isReplyVM(vm) {
  return !!(vm.closest('#replies') || vm.closest('ytd-comment-replies-renderer'));
}

function collectNodeText(node, parts) {
  for (let child = node.firstChild; child; child = child.nextSibling) {
    const t = child.nodeType;
    if (t === 3) {
      parts.push(child.nodeValue || '');
    } else if (t === 1) {
      const tag = child.tagName;
      if (tag === 'BR') parts.push('\n');
      else if (tag === 'IMG') {
        const alt = child.getAttribute('alt');
        if (alt) parts.push(alt);
      } else if (tag !== 'STYLE' && tag !== 'SCRIPT') {
        collectNodeText(child, parts);
      }
    }
  }
}

// 单次遍历提取正文：保留换行与 <br>，同时保留 <img alt="..."> 表情，零 DOM 克隆
export function commentText(vm) {
  const node = textNodeOf(vm);
  if (!node) return '';
  const parts = [];
  collectNodeText(node, parts);
  return parts.join('')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')   // 行内连续空白 → 单个空格
    .replace(/ ?\n ?/g, '\n')    // 去掉换行两侧多余空格
    .replace(/\n{3,}/g, '\n\n')  // 最多保留一个空行
    .trim();
}

// 零重排判断原评论是否处于折叠态
export function isOrigCollapsed(vm) {
  if (!vm) return false;
  const more = vm.querySelector('#more');
  return !!(more && !more.hasAttribute('hidden'));
}

let cachedMetrics = null;

export function getTextMetrics(srcNode) {
  if (cachedMetrics) return cachedMetrics;
  if (!srcNode || typeof getComputedStyle !== 'function') return null;
  const cs = getComputedStyle(srcNode);
  const fs = /px$/.test(cs.fontSize) ? cs.fontSize : '';
  const lh = /px$/.test(cs.lineHeight) ? cs.lineHeight : '';
  if (fs || lh) cachedMetrics = { fs, lh };
  return cachedMetrics;
}

export function resetTextMetrics() {
  cachedMetrics = null;
}

let commentsEl = null;

export function commentsRoot() {
  if (commentsEl && commentsEl.isConnected) return commentsEl;
  commentsEl = document.querySelector('ytd-comments#comments') || document.querySelector('ytd-comments');
  return commentsEl;
}

export function peekCommentsRoot() {
  return commentsEl && commentsEl.isConnected ? commentsEl : null;
}

export function resetCommentsRoot() {
  commentsEl = null;
}

export function eachCommentVM(cb) {
  const host = commentsRoot();
  if (!host) return;
  const replies = getConfig().translateReplies;
  for (const vm of host.querySelectorAll(VM_SEL)) {
    if (ownNode(vm)) continue;
    if (!replies && isReplyVM(vm)) continue;
    cb(vm);
  }
}
