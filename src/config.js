import { BOOLS, CONFIG_KEY, DEFAULTS, LANGS, STYLE_ALIAS, VIEWS } from './constants.js';
import { clamp, log } from './utils.js';

export function readStore(key, dflt) {
  try {
    if (typeof GM_getValue === 'function') {
      const v = GM_getValue(key, null);
      if (v != null) return v;
    }
  } catch (e) { /* fall through */ }
  try {
    if (typeof localStorage === 'undefined') return dflt;
    const raw = localStorage.getItem(key);
    return raw == null ? dflt : JSON.parse(raw);
  } catch (e) {
    return dflt;
  }
}

export function writeStore(key, value) {
  try {
    if (typeof GM_setValue === 'function') {
      GM_setValue(key, value);
      return;
    }
  } catch (e) { /* fall through */ }
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value));
  } catch (e) { log('存储失败', e); }
}

export function sanitize(raw) {
  const c = Object.assign({}, DEFAULTS, raw && typeof raw === 'object' ? raw : {});
  const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
  c.targetLang = pick(c.targetLang, LANGS.map((l) => l[0]), 'auto');
  c.mode = pick(c.mode, VIEWS, 'bilingual');
  c.style = pick(STYLE_ALIAS[c.style] || c.style, ['soft', 'outline', 'plain'], 'soft');
  c.motion = pick(c.motion, ['off', 'medium', 'full'], 'medium');
  c.modifier = pick(c.modifier, ['none', 'alt', 'ctrl', 'shift'], 'none');
  const delay = Number(c.hoverDelay);
  c.hoverDelay = isFinite(delay) ? clamp(Math.round(delay), 0, 1000) : DEFAULTS.hoverDelay;
  for (const k of BOOLS) c[k] = !!c[k];
  return c;
}

const cfgState = { current: sanitize(readStore(CONFIG_KEY, {})) };
let configListener = null;

export function getConfig() {
  return cfgState.current;
}

export function setConfigListener(fn) {
  configListener = fn;
}

// 所有设置改动的唯一入口：写存储 → 按差异刷新界面
export function commit(patch) {
  const prev = cfgState.current;
  cfgState.current = sanitize(Object.assign({}, prev, patch));
  writeStore(CONFIG_KEY, cfgState.current);
  if (configListener) configListener(prev);
}

export function applyRemoteConfig(raw) {
  const prev = cfgState.current;
  cfgState.current = sanitize(raw);
  if (configListener) configListener(prev);
}
