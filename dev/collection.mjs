import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { artistProfile } from '../src/data/site.ts';

const file = resolve('content/museum.json');
const folder = resolve('public/images/collection');
const prefix = '/images/collection/';

export function readMuseum() {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { added: [], changes: {} };
}

export async function saveDisplay(display, works, capacity, {reject, replaceFile}) {
  if (!Array.isArray(display) || display.length !== capacity || new Set(display).size !== capacity) {
    reject(400, '每个展位请选一件不同的作品。');
  }
  const ids = new Set(works.map(item => item.id));
  if (display.some(id => !ids.has(id))) reject(400, '馆藏中找不到所选作品，请刷新后重试。');
  const museum = readMuseum();
  museum.display = display;
  await replaceFile(file, JSON.stringify(museum, null, 2) + '\n');
}

export function replacedOriginals() {
  const { changes } = readMuseum();
  const paintings = JSON.parse(readFileSync(resolve('src/data/exhibition.json'), 'utf8'));
  return paintings.filter(item => changes[item.id])
    .map(item => ({...item, source:'local', artist:artistProfile.name, url:artistProfile.url,
      id:'original-' + item.id, field:'original.' + item.id}));
}

async function upload(image, { validateImage, reject, replaceFile }) {
  const bytes = Buffer.from(await image.arrayBuffer());
  const ext = validateImage(bytes, image.type);
  const { default: sharp } = await import('sharp');
  const original = sharp(bytes);
  let size, preview;
  try {
    const metadata = await original.metadata();
    size = metadata.autoOrient;
    preview = await original.rotate().resize(960, 960, { fit:'inside', withoutEnlargement:true })
      .webp({ quality:86 }).toBuffer();
  } catch {
    reject(415, '无法读取这张图片，请重新选择。');
  }
  const name = createHash('sha256').update(bytes).digest('hex');
  const src = name + '.' + ext;
  const thumb = name + '-preview.webp';
  await mkdir(folder, { recursive:true });
  if (!existsSync(join(folder, src))) await replaceFile(join(folder, src), bytes);
  if (!existsSync(join(folder, thumb))) await replaceFile(join(folder, thumb), preview);
  return { src: prefix + src, preview: prefix + thumb, width: size.width, height: size.height };
}

export async function saveArtwork(form, works, restored, helpers) {
  const { reject, replaceFile, display } = helpers;
  const value = key => typeof form.get(key) === 'string' ? form.get(key).trim() : '';
  let id = value('id');
  let current = works.find(item => item.id === id);
  if (id && !current) reject(404, '展品已变更，请刷新美术馆。');
  const reference = value('reference');
  const restore = reference.startsWith('original-');
  const match = (restore ? replacedOriginals() : works).find(item => item.id === reference);
  if (reference && !match) reject(404, '馆藏中没有这件作品。');
  if (restore && reference !== 'original-' + id) reject(400, '请选择当前画作的原图。');
  const image = form.get('image');
  if (image && !(image instanceof File)) reject(400, '请选择需要上传的图片。');
  if (!image && !match && !current) reject(400, '请选择图片或馆藏作品。');
  const artist = value('artist');
  const profile = /^https:\/\/(?:www\.)?pixiv\.net\/(?:[a-z]{2}\/)?users\/(\d+)\/?$/i.exec(value('url'));
  if (!artist || !profile) reject(400, '请填写画师和完整的 Pixiv 主页网址。');
  const url = 'https://www.pixiv.net/users/' + profile[1];
  const museum = readMuseum();
  const move = !image && match && !restore;
  const replacement = !move && (image || match);
  if (move) {
    if (!current) return { id:reference, clearText:[], unchanged:true };
    const slot = display.indexOf(id);
    if (slot === -1) reject(409, '展位已变更，请刷新美术馆。');
    const previous = display.indexOf(reference);
    if (previous !== -1) display[previous] = id;
    display[slot] = reference;
    museum.display = display;
    id = reference;
    current = match;
  }
  const change = {};
  const clearText = [];
  if (replacement) {
    change.title = image ? artist + ' 的画作' : match.title;
    if (current) clearText.push(current.field + '.title');
  }
  if (replacement || current.artist !== artist) {
    change.artist = artist;
    if (current) clearText.push(current.field + '.role');
  }
  if (replacement || current.url !== url) {
    Object.assign(change, { url, source:'local' });
  }
  if (image) {
    Object.assign(change, await upload(image, helpers));
    change.pages = [];
    change.pageCount = 1;
  } else if (replacement) {
    const { src, preview, width, height, pages = [], pageCount = 1 } = match;
    Object.assign(change, { src, preview, width, height, pages, pageCount });
  }
  const key = id || 'local-' + randomUUID();
  if (!Object.keys(change).length) {
    if (move) await replaceFile(file, JSON.stringify(museum, null, 2) + '\n');
    return { id:key, clearText, unchanged:true };
  }
  if (restore && !image && artist===match.artist && url===match.url) {
    delete museum.changes[id];
  } else if (!id) {
    museum.added.push({ id:key, ...change });
  } else {
    const prior = restored?.includes(id) ? {} : museum.changes[id];
    museum.changes[id] = { ...prior, ...change };
  }
  await replaceFile(file, JSON.stringify(museum, null, 2) + '\n');
  if (current && replacement) {
    const records = [...museum.added, ...Object.values(museum.changes)];
    for (const path of [current.src, current.preview]) {
      if (!/^\/images\/collection\/[a-f0-9]+(?:-preview)?\.(jpg|png|gif|webp|avif)$/.test(path)
        || records.some(row => row.src === path || row.preview === path)) continue;
      await rm(join(folder, path.slice(prefix.length)), { force:true });
    }
  }
  return { id:key, clearText };
}
