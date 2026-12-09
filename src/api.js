import { ACTION_TRANSLATE, CHUNK_CHARS, CHUNK_MAX, ENDPOINT, FALLBACK_CLIENT_VERSION, FETCH_TIMEOUT } from './constants.js';
import { getConfig } from './config.js';
import { clamp, log, now } from './utils.js';

export function varint(n) {
  const out = [];
  let x = n >>> 0;
  while (x >= 0x80) {
    out.push((x & 0x7f) | 0x80);
    x >>>= 7;
  }
  out.push(x);
  return out;
}

export const vField = (f, v) => varint(f * 8).concat(varint(v));
export const bField = (f, bytes) => varint(f * 8 + 2).concat(varint(bytes.length), bytes);
export const utf8 = (s) => Array.from(new TextEncoder().encode(s));

export function b64url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.slice(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// 与网页端一致的 CommentTranslationAction：
//   f1=22, f31={ f2:commentId, f3{f1{f1:原文}}, f4:目标语言, f5:0 }
export function buildAction(commentId, text, dstLang) {
  const inner = bField(1, bField(1, utf8(text)));
  const payload = bField(2, utf8(commentId))
    .concat(bField(3, inner), bField(4, utf8(dstLang)), vField(5, 0));
  return b64url(vField(1, ACTION_TRANSLATE).concat(bField(31, payload)));
}

let clientOverride = null;

// 沙箱里拿不到页面的 ytcfg，优先走 unsafeWindow；任何一步失败都回退到兜底值
export function pageClient() {
  let ctxClient = {};
  let get = () => undefined;
  let data = {};
  const rootLang = typeof document !== 'undefined' && document.documentElement ? document.documentElement.lang : '';
  try {
    const w = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || (typeof window !== 'undefined' ? window : null);
    const cfg = w && w.ytcfg;
    get = (k) => { try { return cfg && typeof cfg.get === 'function' ? cfg.get(k) : undefined; } catch (e) { return undefined; } };
    data = (cfg && cfg.data_) || {};
    ctxClient = (get('INNERTUBE_CONTEXT') || data.INNERTUBE_CONTEXT || {}).client || {};
  } catch (e) { /* use fallbacks */ }
  const client = {
    hl: ctxClient.hl || get('HL') || data.HL || rootLang || 'en',
    gl: ctxClient.gl || get('GL') || data.GL || 'US',
    clientName: 'WEB',
    clientVersion: ctxClient.clientVersion || get('INNERTUBE_CLIENT_VERSION') || data.INNERTUBE_CLIENT_VERSION || FALLBACK_CLIENT_VERSION,
    visitorData: ctxClient.visitorData || get('VISITOR_DATA') || data.VISITOR_DATA || '',
  };
  if (clientOverride) Object.assign(client, clientOverride);
  return client;
}

export function targetLang() {
  const cfg = getConfig();
  return cfg.targetLang === 'auto' ? pageClient().hl : cfg.targetLang;
}

function isHighSurrogate(code) {
  return code >= 0xd800 && code <= 0xdbff;
}

// 按行切分，超长单行优先在句末标点或空白处断点，且不撕裂 UTF-16 代理对
export function splitChunks(text) {
  if (text.length <= CHUNK_CHARS) return [text];
  const out = [];
  let cur = '';
  const minCut = Math.floor(CHUNK_CHARS * 0.6);
  for (const line of text.split('\n')) {
    const joined = cur ? cur + '\n' + line : line;
    if (joined.length <= CHUNK_CHARS) { cur = joined; continue; }
    if (cur) { out.push(cur); cur = ''; }
    let pos = 0;
    while (pos < line.length) {
      if (line.length - pos <= CHUNK_CHARS) {
        out.push(line.slice(pos));
        break;
      }
      const end = pos + CHUNK_CHARS;
      const lo = pos + minCut;
      let cut = -1;
      for (let i = end; i >= lo; i--) {
        if (/[。！？.!?]/.test(line[i - 1])) { cut = i; break; }
      }
      if (cut < 0) {
        for (let i = end; i >= lo; i--) {
          if (/\s/.test(line[i - 1])) { cut = i; break; }
        }
      }
      if (cut < 0) cut = end;
      if (cut > pos + 1 && isHighSurrogate(line.charCodeAt(cut - 1))) cut--;
      out.push(line.slice(pos, cut));
      pos = cut;
    }
  }
  if (cur) out.push(cur);
  if (out.length <= CHUNK_MAX) return out;
  const head = out.slice(0, CHUNK_MAX - 1);
  head.push(out.slice(CHUNK_MAX - 1).join('\n'));
  return head;
}

let deadUntil = 0;
let authFails = 0;
let endpointFails = 0;

export function getDeadUntil() {
  return deadUntil;
}

export function isBreakerPaused() {
  return deadUntil > now();
}

export function breakerPause(ms) {
  deadUntil = Math.max(deadUntil, now() + ms);
}

export function resetBreakerState() {
  deadUntil = 0;
  authFails = 0;
  endpointFails = 0;
}

export function getEndpointFails() {
  return endpointFails;
}

export function incEndpointFails() {
  endpointFails++;
  return endpointFails;
}

export function resetEndpointFails() {
  endpointFails = 0;
}

function timedFetch(url, options, ms) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  return fetch(url, Object.assign({ credentials: 'same-origin', signal: ac.signal }, options))
    .finally(() => clearTimeout(t));
}

function retryMsFrom(res) {
  const ra = Number(res.headers && res.headers.get && res.headers.get('retry-after'));
  if (ra > 0) return clamp(ra * 1000, 5000, 5 * 60 * 1000);
  const rl = Number(res.headers && res.headers.get && res.headers.get('x-rate-limit-reset'));
  if (rl > 1e9) return clamp(rl * 1000 - now(), 5000, 5 * 60 * 1000);
  return 0;
}

export async function callOnce(text, dstLang, commentId) {
  if (deadUntil > now()) throw new Error('paused');
  const cl = pageClient();
  const body = {
    context: {
      client: { hl: cl.hl, gl: cl.gl, clientName: cl.clientName, clientVersion: cl.clientVersion, visitorData: cl.visitorData },
      user: { lockedSafetyMode: false },
      request: { useSsl: true, consistencyTokenJars: [] },
    },
    actions: [buildAction(commentId, text, dstLang)],
  };

  let res;
  try {
    res = await timedFetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-visitor-id': cl.visitorData,
        'x-youtube-client-name': '1',
        'x-youtube-client-version': cl.clientVersion,
      },
      body: JSON.stringify(body),
    }, FETCH_TIMEOUT);
  } catch (e) {
    // 超时与断网都值得重试一次
    const err = new Error(e && e.name === 'AbortError' ? 'timeout' : 'network');
    err.retryable = true;
    throw err;
  }

  if (res.status === 401 || res.status === 403) {
    if (++authFails >= 3) { breakerPause(5 * 60 * 1000); authFails = 0; }
    throw new Error('auth');
  }
  if (res.status === 429) {
    breakerPause(retryMsFrom(res) || 60 * 1000);
    const e = new Error('rate');
    e.defer = true;
    throw e;
  }
  if (res.status === 400 || res.status === 404 || res.status === 405) {
    let detail = '';
    try { detail = (await res.text()).slice(0, 160); } catch (e) { /* ignore */ }
    log('接口拒绝请求 HTTP ' + res.status, detail);
    const e = new Error('endpoint');
    e.status = res.status;
    throw e;
  }
  if (!res.ok) {
    const e = new Error('http ' + res.status);
    e.retryable = true;
    throw e;
  }

  authFails = 0;
  const json = await res.json();
  const muts = (((json || {}).frameworkUpdates || {}).entityBatchUpdate || {}).mutations || [];
  let out = '';
  for (const m of muts) {
    const t = ((m || {}).payload || {}).commentEntityPayload;
    if (t && t.translatedContent && typeof t.translatedContent.content === 'string') out += (out ? '\n' : '') + t.translatedContent.content;
  }
  if (!out.trim()) throw new Error('empty');
  return out;
}

export async function translate(text, dstLang, commentId) {
  const chunks = splitChunks(text);
  const parts = [];
  for (const c of chunks) {
    let err = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        parts.push(await callOnce(c, dstLang, commentId));
        endpointFails = 0;
        err = null;
        break;
      } catch (e) {
        err = e;
        // 页面客户端上下文被拒（clientVersion 为空/异常会 404）：换兼容上下文再试一次
        if (e && e.message === 'endpoint' && attempt === 0) {
          if (!clientOverride) {
            clientOverride = { clientName: 'WEB', clientVersion: FALLBACK_CLIENT_VERSION, visitorData: '' };
            log('原生接口拒绝了页面客户端上下文，改用兼容上下文重试');
          }
          continue;
        }
        if (!e || !e.retryable) break;
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      }
    }
    if (err) throw err;
  }
  return parts.join('\n');
}
