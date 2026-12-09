export const VERSION = '0.3.0';
export const ENDPOINT = '/youtubei/v1/comment/perform_comment_action?prettyPrint=false';
export const ACTION_TRANSLATE = 22;
// 接口要求 context.client.clientVersion 非空（为空会 404）；页面取不到时用这个兜底
export const FALLBACK_CLIENT_VERSION = '2.20261023.01.00';
export const CONFIG_KEY = 'ytn_config_v1';
export const CACHE_KEY = 'ytn_cache_v1';
export const OWN_SEL = '.ytn-box, .ytn-overlay, .ytn-toast-host, .ytn-toolbar';
export const VM_SEL = 'ytd-comment-view-model';
export const TEXT_SEL = '#content-text';
export const CACHE_LIMIT = 1000;
export const CACHE_TTL = 3 * 24 * 3600 * 1000;
export const CHUNK_CHARS = 1200;
export const CHUNK_MAX = 12;
export const FETCH_TIMEOUT = 15000;
export const AUTO_DWELL = 380;
export const QUEUE_CONCURRENCY = 2;
export const QUEUE_GAP = 140;
export const PAUSE_MS = 45 * 1000;
export const TAG = '[YT评论区翻译]';

export const VIEWS = ['translation', 'bilingual', 'original'];
export const VIEW_LABEL = { translation: '译文', bilingual: '双语', original: '原文' };

export const LANGS = [
  ['auto', '跟随界面语言'],
  ['zh-CN', '简体中文'],
  ['zh-TW', '繁體中文'],
  ['en', 'English'],
  ['ja', '日本語'],
  ['ko', '한국어'],
  ['ru', 'Русский'],
  ['uk', 'Українська'],
  ['es', 'Español'],
  ['fr', 'Français'],
  ['de', 'Deutsch'],
  ['it', 'Italiano'],
  ['pt', 'Português'],
  ['nl', 'Nederlands'],
  ['pl', 'Polski'],
  ['tr', 'Türkçe'],
  ['ar', 'العربية'],
  ['hi', 'हिन्दी'],
  ['vi', 'Tiếng Việt'],
  ['th', 'ไทย'],
  ['id', 'Bahasa Indonesia'],
];

export const DEFAULTS = Object.freeze({
  targetLang: 'auto',
  mode: 'bilingual',
  style: 'soft',
  motion: 'medium',
  hover: true,
  hoverDelay: 200,
  modifier: 'none',
  skipSame: true,
  autoTranslate: false,
  translateReplies: true,
  takeoverNative: true,
  persistCache: true,
  showToolbar: true,
});

export const BOOLS = ['hover', 'skipSame', 'autoTranslate', 'translateReplies', 'takeoverNative', 'persistCache', 'showToolbar'];
export const STYLE_ALIAS = { quote: 'soft', card: 'soft', minimal: 'plain' };
export const MOD_KEYS = { AltLeft: 'alt', AltRight: 'alt', ControlLeft: 'ctrl', ControlRight: 'ctrl', ShiftLeft: 'shift', ShiftRight: 'shift' };

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
export const SUPPORTED_PATH_RE = /^\/(?:watch(?:$|\/)|live\/|shorts\/|post\/|@[^/]+\/(?:community|posts)(?:$|\/)|channel\/[^/]+\/(?:community|posts)(?:$|\/)|c\/[^/]+\/(?:community|posts)(?:$|\/))/;
