import test from 'node:test';
import assert from 'node:assert/strict';

import { CHUNK_CHARS, CHUNK_MAX, DEFAULTS } from '../src/constants.js';
import { hashPair, isSupportedPage } from '../src/utils.js';
import { sanitize } from '../src/config.js';
import { detectLang, isSameLang } from '../src/lang.js';
import { buildAction, splitChunks } from '../src/api.js';
import { cacheGet, cacheKey, cacheSet, clearCache } from '../src/cache.js';

test('utils: isSupportedPage 匹配视频/直播/Shorts/帖子，排除首页与搜索页', () => {
  assert.equal(isSupportedPage('/watch'), true);
  assert.equal(isSupportedPage('/watch/'), true);
  assert.equal(isSupportedPage('/live/abc123'), true);
  assert.equal(isSupportedPage('/shorts/xyz'), true);
  assert.equal(isSupportedPage('/post/Ugkx123'), true);
  assert.equal(isSupportedPage('/@Noctyn/community'), true);
  assert.equal(isSupportedPage('/@Noctyn/posts'), true);
  assert.equal(isSupportedPage('/channel/UC123/community'), true);
  assert.equal(isSupportedPage('/c/FooBar/posts'), true);

  assert.equal(isSupportedPage('/'), false);
  assert.equal(isSupportedPage('/results'), false);
  assert.equal(isSupportedPage('/feed/subscriptions'), false);
  assert.equal(isSupportedPage('/@Noctyn/videos'), false);
});

test('config: sanitize 旧样式别名、hoverDelay 钳位与非法值兜底', () => {
  assert.equal(sanitize({ style: 'quote' }).style, 'soft');
  assert.equal(sanitize({ style: 'card' }).style, 'soft');
  assert.equal(sanitize({ style: 'minimal' }).style, 'plain');
  assert.equal(sanitize({ style: 'unknown' }).style, DEFAULTS.style);

  assert.equal(sanitize({ hoverDelay: -50 }).hoverDelay, 0);
  assert.equal(sanitize({ hoverDelay: 1200 }).hoverDelay, 1000);
  assert.equal(sanitize({ hoverDelay: 259.6 }).hoverDelay, 260);
  assert.equal(sanitize({ hoverDelay: 'not-a-number' }).hoverDelay, DEFAULTS.hoverDelay);

  assert.equal(sanitize({ mode: 'invalid', targetLang: 'xx', modifier: 'meta' }).mode, DEFAULTS.mode);
  assert.equal(sanitize({ targetLang: 'xx' }).targetLang, 'auto');
  assert.equal(sanitize({ modifier: 'meta' }).modifier, 'none');
});

test('lang: detectLang 与 isSameLang 正确处理英文短评与多语种', () => {
  assert.equal(detectLang('I am here'), 'en');
  assert.equal(detectLang('A nice day'), 'en');
  assert.equal(detectLang('To be or not to be'), 'en');
  assert.equal(isSameLang('I am here', 'en'), true);
  assert.equal(isSameLang('I am here', 'zh-CN'), false);

  assert.equal(detectLang('这是一条中文评论'), 'zh');
  assert.equal(isSameLang('这是一条中文评论', 'zh-CN'), true);
  assert.equal(detectLang('これはテストです'), 'ja');
  assert.equal(detectLang('안녕하세요 반갑습니다'), 'ko');
  assert.equal(detectLang('Привет мир как дела'), 'cyr');
  assert.equal(isSameLang('Привет мир как дела', 'ru'), true);
  assert.equal(detectLang('Привет, всё хорошо'), 'ru');
  assert.equal(detectLang('Привіт як справи і що нового'), 'uk');
  assert.equal(detectLang('Cảm ơn bạn rất nhiều'), 'vi');

  assert.equal(detectLang('😂😂😂 https://youtu.be/abc @user'), 'none');
  assert.equal(isSameLang('😂😂😂 https://youtu.be/abc @user', 'ja'), true);
});

test('api: splitChunks 智能断点切分与代理对保护', () => {
  const short = 'Hello world';
  assert.deepEqual(splitChunks(short), [short]);

  const multiLine = ['a'.repeat(700), 'b'.repeat(700)].join('\n');
  assert.equal(splitChunks(multiLine).length, 2);

  // 超长单行带句末标点：优先在句末切分，不从单词中间截断
  const sentenceA = 'Word '.repeat(180) + 'End.';
  const sentenceB = ' Next sentence '.repeat(40);
  const chunks = splitChunks(sentenceA + sentenceB);
  assert.equal(chunks.length, 2);
  assert.ok(chunks[0].endsWith('End.'));
  assert.ok(chunks[0].length <= CHUNK_CHARS);

  // 高代理项边界不撕裂 Emoji
  const prefix = 'a'.repeat(CHUNK_CHARS - 1);
  const withEmoji = prefix + '😂' + 'b'.repeat(200);
  const emojiChunks = splitChunks(withEmoji);
  assert.equal(emojiChunks[0].length, CHUNK_CHARS - 1);
  assert.ok(emojiChunks[1].startsWith('😂'));

  // 不超过 CHUNK_MAX
  const huge = Array.from({ length: 20 }, (_, i) => `Line ${i} ` + 'x'.repeat(1000)).join('\n');
  assert.ok(splitChunks(huge).length <= CHUNK_MAX);
});

test('api: buildAction 生成合法的 Base64URL Protobuf 载荷', () => {
  const token = buildAction('Ugw123', 'Hello', 'zh-CN');
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  const raw = Buffer.from(token.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  // f1 varint 22 -> tag (1<<3)|0 = 0x08, val 0x16
  assert.equal(raw[0], 0x08);
  assert.equal(raw[1], 22);
  assert.ok(raw.toString('utf8').includes('Ugw123'));
  assert.ok(raw.toString('utf8').includes('Hello'));
  assert.ok(raw.toString('utf8').includes('zh-CN'));
});

test('cache: 文本级缓存键跨评论复用并支持 LRU 淘汰', () => {
  clearCache();
  const k1 = cacheKey('Same comment', 'zh-CN');
  const k2 = cacheKey('Same comment', 'zh-CN');
  const k3 = cacheKey('Same comment', 'ja');
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(hashPair('abc'), hashPair('abd'));

  cacheSet(k1, '同一条评论');
  assert.equal(cacheGet(k1), '同一条评论');
  assert.equal(cacheGet(k3), null);

  for (let i = 0; i < 1005; i++) {
    cacheSet(cacheKey('item-' + i, 'zh-CN'), '译文-' + i);
  }
  // 最早插入且未被续期的 item-0..item-4 应被淘汰
  assert.equal(cacheGet(cacheKey('item-0', 'zh-CN')), null);
  assert.equal(cacheGet(cacheKey('item-1004', 'zh-CN')), '译文-1004');
  clearCache();
});
