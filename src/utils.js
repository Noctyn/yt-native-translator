import { SUPPORTED_PATH_RE, TAG } from './constants.js';

export const now = () => Date.now();

export const clamp = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);

export const log = (...args) => {
  try { console.warn(TAG, ...args); } catch (e) { /* ignore */ }
};

export const norm = (s) => String(s || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');

export function h(tag, attrs, kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.setAttribute('style', v);
      else if (k.length > 2 && k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  if (kids != null) for (const kid of [].concat(kids)) if (kid) el.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
  return el;
}

export function hash32(str) {
  let x = 5381;
  for (let i = 0; i < str.length; i++) x = ((x << 5) + x + str.charCodeAt(i)) >>> 0;
  return x.toString(36);
}

// 双 32 位哈希（DJB2 + FNV-1a），用于免 commentId 的高防碰撞缓存键
export function hashPair(str) {
  let h1 = 5381;
  let h2 = 2166136261;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = ((h1 << 5) + h1 + ch) >>> 0;
    h2 = Math.imul(h2 ^ ch, 16777619) >>> 0;
  }
  return h1.toString(36) + '_' + h2.toString(36);
}

export function debounce(fn, ms) {
  let t = 0;
  return function () {
    clearTimeout(t);
    t = setTimeout(fn, ms);
  };
}

export function isSupportedPage(pathname) {
  const p = typeof pathname === 'string'
    ? pathname
    : (typeof location !== 'undefined' ? location.pathname : '');
  return SUPPORTED_PATH_RE.test(p);
}

// YouTube 开了 Trusted Types，不能用 innerHTML；图标一律用 createElementNS 拼
export const SVG_NS = 'http://www.w3.org/2000/svg';
export const ICONS = {
  globe: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M3 12h18' }], ['path', { d: 'M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z' }]],
  tune: [['path', { d: 'M4 7h8' }], ['path', { d: 'M18 7h2' }], ['circle', { cx: 15, cy: 7, r: 3 }], ['path', { d: 'M4 17h2' }], ['path', { d: 'M12 17h8' }], ['circle', { cx: 9, cy: 17, r: 3 }]],
  copy: [['rect', { x: 8, y: 8, width: 14, height: 14, rx: 2, ry: 2 }], ['path', { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' }]],
  check: [['path', { d: 'M20 6 9 17l-5-5' }]],
  close: [['path', { d: 'M18 6 6 18' }], ['path', { d: 'm6 6 12 12' }]],
  retry: [['path', { d: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8' }], ['path', { d: 'M21 3v5h-5' }]],
  alert: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 8v5' }], ['path', { d: 'M12 16.5h.01' }]],
  scan: [['path', { d: 'M3 7V5a2 2 0 0 1 2-2h2' }], ['path', { d: 'M17 3h2a2 2 0 0 1 2 2v2' }], ['path', { d: 'M21 17v2a2 2 0 0 1-2 2h-2' }], ['path', { d: 'M7 21H5a2 2 0 0 1-2-2v-2' }], ['path', { d: 'M7 12h10' }], ['path', { d: 'M9 8h6' }], ['path', { d: 'M9 16h6' }]],
};

export function icon(name, size) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size || 18));
  svg.setAttribute('height', String(size || 18));
  svg.setAttribute('class', 'ytn-ico');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of ICONS[name] || []) {
    const n = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) n.setAttribute(k, String(attrs[k]));
    svg.appendChild(n);
  }
  return svg;
}

export function setIcon(btn, name, size) {
  const next = icon(name, size);
  const old = btn.querySelector('svg');
  if (old) old.replaceWith(next);
  else btn.prepend(next);
}
