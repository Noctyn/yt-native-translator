import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'yt-native-translator.user.js');

const MODULES = [
  'constants.js',
  'utils.js',
  'config.js',
  'lang.js',
  'api.js',
  'cache.js',
  'dom.js',
  'ui/toast.js',
  'ui/controls.js',
  'ui/box.js',
  'ui/toolbar.js',
  'ui/panel.js',
  'queue.js',
  'triggers.js',
  'main.js',
];

function stripModuleSyntax(code, cssLiteral) {
  let out = code.replace(/\r\n/g, '\n');
  // 剥离顶层单行/多行 import 语句
  out = out.replace(/^import\s+(?:[\s\S]*?\s+from\s+)?['"][^'"]+['"];?\n?/gm, '');
  // 剥离顶层 export 关键字
  out = out.replace(/^export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, '');
  // 替换构建期样式占位表达式
  out = out.replace(
    /typeof __YTN_STYLE_CSS__ !== 'undefined' \? __YTN_STYLE_CSS__ : ''/g,
    cssLiteral
  );
  return out.trim();
}

function escapeTemplateLiteral(str) {
  return str
    .replace(/\r\n/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$\{/g, '\\${');
}

function indent(code, spaces = 2) {
  const pad = ' '.repeat(spaces);
  return code
    .split('\n')
    .map((line) => (line.length ? pad + line : ''))
    .join('\n');
}

export function generateBundle() {
  const header = fs.readFileSync(path.join(SRC, 'header.txt'), 'utf8').replace(/\r\n/g, '\n').trimEnd();
  const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8').replace(/\r\n/g, '\n').trim();
  const cssLiteral = '`\n' + escapeTemplateLiteral(css) + '\n`';

  const sections = [];
  for (const rel of MODULES) {
    const raw = fs.readFileSync(path.join(SRC, rel), 'utf8');
    const body = stripModuleSyntax(raw, cssLiteral);
    sections.push(`/* ── src/${rel} ── */\n\n${body}`);
  }

  const inner = sections.join('\n\n');
  const bundled = `${header}\n\n(function () {\n  'use strict';\n\n${indent(inner, 2)}\n})();\n`;

  // 语法与作用域冲突校验
  new vm.Script(bundled, { filename: 'yt-native-translator.user.js' });
  return bundled;
}

const checkOnly = process.argv.includes('--check');
const nextContent = generateBundle();

if (checkOnly) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
  if (cur !== nextContent) {
    console.error('BUILD CHECK FAILED: yt-native-translator.user.js is out of date. Run `npm run build`.');
    process.exit(1);
  }
  console.log('BUILD CHECK OK: yt-native-translator.user.js is up to date (' + nextContent.length + ' bytes).');
} else {
  fs.writeFileSync(OUT, nextContent, 'utf8');
  console.log('Built yt-native-translator.user.js (' + nextContent.length + ' bytes, ' + nextContent.split('\n').length + ' lines).');
}
