import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { fieldStyle, localFace, webFamily } from '../src/data/edits.ts';

const read = file => readFileSync(file, 'utf8');
const hash = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 12);
const system = {
  serif: ['Times New Roman', 'Tinos / Noto Serif SC'],
  mono: ['Consolas', 'Cousine'],
  yahei: ['Microsoft YaHei', 'Noto Sans SC'],
  kaiti: ['KaiTi', 'Noto Serif SC'],
  simsun: ['SimSun', 'Noto Serif SC'],
  heiti: ['SimHei', 'Noto Sans SC'],
};

function* walk(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* walk(child);
}
function nodeText(node) {
  return node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(nodeText).join('');
}

function usedFaces(pages, edits) {
  const selected = new Map();
  for (const { font } of Object.values(edits.fields)) {
    if (!font || selected.has(font)) continue;
    const face = localFace(font);
    if (!face && !Object.hasOwn(system, font)) continue;
    selected.set(font, { font, face, style: fieldStyle({ font }), chars: new Set() });
  }
  if (!selected.size) return [];
  function collect(style, text) {
    if (!style || !text.trim()) return;
    for (const item of selected.values()) {
      if (style !== item.style && !style.startsWith(item.style + ';')) continue;
      for (const char of text) item.chars.add(char);
    }
  }
  for (const page of pages) {
    for (const node of walk(parse(read(page)))) {
      const style = node.attrs?.find(a => a.name === 'style')?.value;
      if (style?.startsWith('font-family:')) collect(style, nodeText(node));
      const names = node.attrs?.find(a => a.name === 'data-identities')?.value;
      if (names) for (const entry of JSON.parse(names)) collect(entry.style, entry.text);
    }
  }
  return [...selected.values()].filter(item => item.chars.size);
}

function faceRule(family, weight, file, range = '') {
  return `@font-face{font-family:${JSON.stringify(family)};font-style:normal;font-weight:${weight};font-display:swap;src:url("./${file}");${range}}`;
}

function serifSlices(directory, chars) {
  const base = dirname(fileURLToPath(import.meta.resolve('@fontsource-variable/noto-serif-sc/unicode.json')));
  const ranges = JSON.parse(read(join(base, 'unicode.json')));
  const css = [];
  for (const [part, range] of Object.entries(ranges)) {
    const intervals = range.split(',').map(s => s.trim().slice(2).split('-').map(n => parseInt(n, 16)));
    const used = [...chars].some(char => intervals.some(([a,b=a]) => {
      const code = char.codePointAt(0);
      return a <= code && code <= b;
    }));
    if (!used) continue;
    const file = 'noto-serif-sc-' + part.replace(/[\[\]]/g, '') + '-wght-normal.woff2';
    const bytes = readFileSync(join(base, 'files', file));
    const dest = file.replace('.woff2', '-' + hash(bytes) + '.woff2');
    writeFileSync(join(directory, dest), bytes);
    css.push(faceRule('Noto Serif SC Variable', '200 900', dest, 'unicode-range:' + range + ';'));
  }
  return css;
}

function licensedFile(directory, family, weight, record) {
  const source = resolve('../ToolsMaterials/Assets/Fonts');
  const inside = path => {
    const full = resolve(source,path);
    if (!full.startsWith(source + sep)) {
      throw new Error('网页字体与许可必须位于 ToolsMaterials/Assets/Fonts 下。');
    }
    return full;
  };
  const path = inside(record.file), license = inside(record.license);
  const ext = extname(path).toLowerCase();
  if (!['.woff','.woff2'].includes(ext) || extname(license).toLowerCase() !== '.txt' || !read(license).trim()) {
    throw new Error('请提供已授权的 WOFF / WOFF2 与许可原文 TXT。');
  }
  const name = 'web-' + hash(readFileSync(path));
  copyFileSync(path, join(directory, name + ext));
  copyFileSync(license, join(directory, name + '.txt'));
  return faceRule(family, weight, name + ext);
}

export function publishFonts(out, logger = console) {
  const pages = readdirSync(out,{recursive:true}).filter(f => f.endsWith('.html')).map(f => join(out,f));
  const directory = join(out,'fonts');
  const selected = usedFaces(pages, JSON.parse(read('content/edits.json')));
  const manual = existsSync('content/webfonts.json') ? JSON.parse(read('content/webfonts.json')) : {};
  const rules = [], serif = new Set();
  for (const {font,face,chars} of selected) {
    const family = face?.family ?? system[font][0];
    const weight = face?.weight ?? 400;
    const alias = face && webFamily(face);
    const description = family + ' ' + weight;
    if (Object.hasOwn(manual, font)) {
      rules.push(licensedFile(directory, alias ?? family, weight, manual[font]));
      logger.info(description + ' · 已附带授权的网页字体和许可');
    } else if (alias === 'Noto Sans SC Variable') {
      logger.info(description + ' · 复用站内可变字体');
    } else if (alias === 'Noto Serif SC Variable') {
      for (const c of chars) serif.add(c);
    } else if (alias) {
      const text = [...chars].sort().join('');
      const name = alias + '-' + hash(text);
      const result = JSON.parse(execFileSync('python', ['-X','utf8','scripts/subset-local.py'], {
        windowsHide:true, encoding:'utf8', input:JSON.stringify({ family,weight,text,directory,name }),
      }));
      if (!result.characters) {
        logger.warn(description + ' · 缺少全部 ' + result.missing + ' 个字符，使用站内后备字体');
        continue;
      }
      rules.push(faceRule(alias,weight,name + '.woff'));
      logger.info(description + ' · 已打包 ' + result.characters + ' 字符，' + result.missing + ' 字符使用后备字体');
    } else {
      const fallback = system[font]?.[1] ?? '站内字体';
      logger.warn(description + ' · 未包含原字体文件，未安装时使用 ' + fallback);
    }
  }
  if (serif.size) {
    const slices = serifSlices(directory,serif);
    rules.push(...slices);
    logger.info('Noto Serif SC · 已打包 ' + slices.length + ' 个可变字体分片');
  }
  if (!rules.length) return;
  const css = rules.join('\n');
  const file = 'selected-' + hash(css) + '.css';
  writeFileSync(join(directory,file),css);
  const link = `<link rel="stylesheet" href="/fonts/${file}">`;
  for (const page of pages) writeFileSync(page,read(page).replace('</head>',link+'</head>'));
}

export const webfonts = {
  name: 'lnu-webfonts',
  hooks: {
    'astro:build:done': ({ dir, logger }) => publishFonts(fileURLToPath(dir),logger),
  },
};
