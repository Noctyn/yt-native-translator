import { CACHE_KEY, CACHE_LIMIT, CACHE_TTL } from './constants.js';
import { getConfig, readStore, writeStore } from './config.js';
import { debounce, hashPair, now } from './utils.js';

const cache = new Map();
let cacheLoaded = false;
let cacheDirty = false;

export function loadCache() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  const raw = readStore(CACHE_KEY, null);
  if (!Array.isArray(raw)) return;
  const cut = now() - CACHE_TTL;
  for (const [k, v] of raw) if (v && v.t > cut && typeof v.v === 'string') cache.set(k, v);
}

export function flushCacheNow() {
  if (!getConfig().persistCache || !cacheDirty) return;
  cacheDirty = false;
  const merged = new Map();
  const cut = now() - CACHE_TTL;
  try {
    const raw = readStore(CACHE_KEY, null);
    if (Array.isArray(raw)) for (const [k, v] of raw) if (v && v.t > cut) merged.set(k, v);
  } catch (e) { /* ignore */ }
  for (const [k, v] of cache) merged.set(k, v);
  const arr = Array.from(merged.entries()).sort((a, b) => b[1].t - a[1].t).slice(0, CACHE_LIMIT);
  writeStore(CACHE_KEY, arr);
}

const flushCache = debounce(() => {
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(() => flushCacheNow(), { timeout: 5000 });
  } else {
    flushCacheNow();
  }
}, 15000);

export function markCacheDirty() {
  cacheDirty = true;
}

export function cacheSize() {
  return cache.size;
}

export function cacheKey(text, lang) {
  return 't|' + lang + '|' + text.length + '|' + hashPair(text);
}

export function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.t < now() - CACHE_TTL) { cache.delete(key); return null; }
  hit.t = now();
  cache.delete(key);
  cache.set(key, hit);
  return hit.v;
}

export function cacheSet(key, value) {
  cache.set(key, { v: value, t: now() });
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cacheDirty = true;
  if (getConfig().persistCache) flushCache();
}

export function clearCache() {
  cache.clear();
  cacheLoaded = true;
  cacheDirty = false;
  writeStore(CACHE_KEY, []);
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(CACHE_KEY);
  } catch (e) { /* ignore */ }
}

const inflight = new Map();
export function dedupe(key, factory) {
  if (inflight.has(key)) return inflight.get(key);
  const p = factory().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
