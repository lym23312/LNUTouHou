import { existsSync, readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fonts, localFontId } from '../src/data/edits.ts';
import { readMuseum, saveArtwork, saveDisplay } from './collection.mjs';

const editsFile = resolve('content/edits.json');
const imagesDir = resolve('public/images/edits');
const mime = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' };

const legacy = new Map();
if (process.platform === 'win32') {
  for (const [file, family] of [['微软繁线体.TTF', '微软繁线体'], ['文鼎CS细等线.TTF', '文鼎CS細等線']]) {
    const path = join(process.env.WINDIR, 'Fonts', file);
    if (existsSync(path)) legacy.set('/fonts/legacy-' + legacy.size + '.woff', { path, family });
  }
}
export const legacyStyles = Array.from(legacy, ([url, { family }]) =>
  `@font-face{font-family:"${family}";src:url("/__edit${url}") format("woff");font-display:swap}`
).join('\n');

async function legacyPreview(face) {
  if (!face.preview) {
    face.preview = promisify(execFile)('python', ['-X', 'utf8', resolve('dev/legacy-font.py'), face.path], {
      encoding: 'buffer', maxBuffer: 16 * 1024 * 1024, windowsHide: true,
    }).then(result => result.stdout);
  }
  try {
    return await face.preview;
  } catch (error) {
    face.preview = undefined;
    throw error;
  }
}

let catalogue;
async function installedFonts(refresh = false) {
  if (process.platform !== 'win32') reject(501, '本机字体读取需要 Windows。');
  if (!catalogue || refresh) {
    catalogue = promisify(execFile)('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-File', resolve('dev/windows-fonts.ps1'),
    ], { windowsHide: true, encoding: 'utf8' }).then(({ stdout }) => JSON.parse(stdout));
  }
  try {
    return await catalogue;
  } catch (err) {
    catalogue = undefined;
    console.error('无法读取 Windows 字体', err);
    reject(500, '本机字体读取失败，请刷新字体列表。');
  }
}

export function readEdits() {
  return JSON.parse(readFileSync(editsFile, 'utf8'));
}

export function editsForPage(edits, page) {
  const fields = { ...edits.fields };
  const pictures = { ...edits.pictures };
  const defaults = edits.defaults?.[page];
  if (defaults) {
    for (const key of defaults.fields) delete fields[key];
    for (const key of defaults.pictures) delete pictures[key];
  }
  return defaults?.collection ? { fields, pictures, restoredArt: defaults.collection } : { fields, pictures };
}

function resumeEdit(edits, page, type, key) {
  const defaults = edits.defaults?.[page];
  if (!defaults) return;
  defaults[type] = defaults[type].filter(id => id !== key);
  if (!defaults.fields.length && !defaults.pictures.length && !defaults.collection?.length) delete edits.defaults[page];
  if (!Object.keys(edits.defaults).length) delete edits.defaults;
}

function writeEdits(edits) {
  return replaceFile(editsFile, JSON.stringify(edits, null, 2) + '\n');
}

async function replaceFile(path, data) {
  const temp = path + '.tmp';
  try {
    await writeFile(temp, data);
    await rename(temp, path);
  } catch (err) {
    await rm(temp, { force: true });
    throw err;
  }
}

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function body(req, limit) {
  if (Number(req.headers['content-length']) > limit) reject(413, '上传内容过大。');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) reject(413, '上传内容过大。');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function textChange(bytes, fields) {
  let data;
  try {
    data = JSON.parse(bytes.toString('utf8'));
  } catch {
    reject(400, '文字数据格式不正确。');
  }
  const { id, value } = data ?? {};
  if (typeof id !== 'string' || !/^[\w.-]+$/.test(id) || Object.hasOwn(Object.prototype, id) ||
      !value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !['text', 'font', 'color', 'scale'].includes(key))) {
    reject(400, '文字编辑项无效。');
  }
  const { text, font, color, scale } = value;
  if ((text !== undefined && typeof text !== 'string') ||
      (font !== undefined && typeof font !== 'string') ||
      (color !== undefined && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))) ||
      (scale !== undefined && !(typeof scale === 'number' && scale >= 50 && scale <= 300))) {
    reject(400, '请检查文字、字体、颜色和字号。');
  }
  if (font !== undefined && !Object.hasOwn(fonts, font) && fields[id]?.font !== font) {
    const installed = await installedFonts();
    if (!installed.some(face => localFontId(face) === font)) reject(400, '找不到所选字体，请刷新字体列表。');
  }
  return { id, value };
}

function imageExtension(bytes) {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  const header = bytes.toString('latin1', 0, 12);
  if (/^GIF8[79]a/.test(header)) return 'gif';
  if (header.startsWith('RIFF') && header.endsWith('WEBP')) return 'webp';
  if (header.slice(4, 8) === 'ftyp' && ['avif', 'avis'].includes(header.slice(8))) return 'avif';
}

function validateImage(bytes, type) {
  if (bytes.length > 25 * 1024 * 1024) reject(413, '每张图片不能超过 25 MB。');
  const ext = imageExtension(bytes);
  if (!ext || type !== mime[ext]) reject(415, '请选择 JPG、PNG、WebP、GIF 或 AVIF 图片。');
  return ext;
}

async function save(req, server) {
  const type = req.headers['content-type']?.split(';')[0];
  const page = req.headers['x-editor-page'];
  if (typeof page !== 'string' || !/^(menu|\/(?:[a-z0-9-]+\/)*)$/.test(page)) {
    reject(400, '请重新打开要编辑的页面。');
  }
  if (req.url === '/display') {
    if (page !== '/gallery/') reject(400, '请从美术馆选择展品。');
    if (type !== 'application/json') reject(415, '请提交 JSON 格式的布展清单。');
    const { getCollection, getExhibition } = await server.ssrLoadModule('/src/data/collection.ts');
    const edits = editsForPage(readEdits(),page);
    const data = JSON.parse((await body(req, 4096)).toString('utf8'));
    await saveDisplay(data?.display, getCollection(edits), getExhibition(edits).length, {replaceFile, reject});
    return { ok:true };
  }
  if (req.url === '/collection') {
    if (page !== '/gallery/') reject(400, '请从美术馆编辑作品。');
    if (type !== 'multipart/form-data') reject(415, '请提交画作与作品资料。');
    const bytes = await body(req, 25 * 1024 * 1024 + 256 * 1024);
    let form;
    try {
      form = await new Response(bytes, { headers: { 'content-type': req.headers['content-type'] } }).formData();
    } catch {
      reject(400, '画作表单格式不正确。');
    }
    const edits = readEdits();
    const current = editsForPage(edits, page);
    const { getCollection, getExhibition } = await server.ssrLoadModule('/src/data/collection.ts');
    const display = getExhibition(current).map(item => item.id);
    const result = await saveArtwork(form, getCollection(current), current.restoredArt, {validateImage, replaceFile, reject, display});
    const { id, clearText } = result;
    let changed = false;
    for (const key of clearText) {
      const value = edits.fields[key];
      if (!value || value.text === undefined) continue;
      delete value.text;
      if (!Object.keys(value).length) delete edits.fields[key];
      changed = true;
    }
    if (!result.unchanged && current.restoredArt?.includes(id)) {
      resumeEdit(edits, page, 'collection', id);
      changed = true;
    }
    if (changed) await writeEdits(edits);
    return { id };
  }
  if (req.url === '/restore') {
    if (type !== 'application/json') reject(415, '请提交 JSON 格式的页面数据。');
    const requested = JSON.parse((await body(req, 256 * 1024)).toString('utf8'));
    if (!Array.isArray(requested?.fields) || !Array.isArray(requested?.pictures)) reject(400, '页面信息不完整。');
    const edits = readEdits();
    const fields = new Set(requested.fields);
    const pictures = new Set(requested.pictures);
    const defaults = {
      fields: Object.keys(edits.fields).filter(id => fields.has(id)),
      pictures: Object.keys(edits.pictures).filter(id => pictures.has(id)),
    };
    if (page === '/gallery/') {
      const { getExhibition } = await server.ssrLoadModule('/src/data/collection.ts');
      const visible = getExhibition(edits);
      for (const { field } of visible) {
        for (const key of ['title', 'role', 'number']) fields.add(field + '.' + key);
      }
      defaults.fields = Object.keys(edits.fields).filter(id => fields.has(id));
      const changes = readMuseum().changes;
      defaults.collection = visible.filter(item => changes[item.id]).map(item => item.id);
    }
    if (defaults.fields.length || defaults.pictures.length || defaults.collection?.length) {
      edits.defaults ??= {};
      edits.defaults[page] = defaults;
      await writeEdits(edits);
    }
    return { ok: true };
  }
  if (req.url === '/text') {
    if (type !== 'application/json') reject(415, '请提交 JSON 格式的文字。');
    const edits = readEdits();
    const { id, value } = await textChange(await body(req, 256 * 1024), edits.fields);
    if (Object.keys(value).length) edits.fields[id] = value;
    else delete edits.fields[id];
    resumeEdit(edits, page, 'fields', id);
    await writeEdits(edits);
    return { ok: true };
  }

  const id = /^\/picture\/(\d+)$/.exec(req.url)?.[1];
  const { pictures } = await server.ssrLoadModule('/src/data/pictures.ts');
  if (!Object.values(pictures).some(slot => String(slot.n) === id)) reject(404, '找不到该图片编号。');
  const bytes = await body(req, 25 * 1024 * 1024);
  const ext = validateImage(bytes, type);
  const edits = readEdits();
  const previous = edits.pictures[id]?.split('?')[0];
  const name = id + '.' + ext;
  const src = '/images/edits/' + name + '?v=' + Date.now().toString(36);
  await mkdir(imagesDir, { recursive: true });
  await replaceFile(join(imagesDir, name), bytes);
  edits.pictures[id] = src;
  resumeEdit(edits, page, 'pictures', id);
  await writeEdits(edits);
  for (const oldExt of Object.keys(mime)) {
    if (oldExt !== ext && previous === '/images/edits/' + id + '.' + oldExt) {
      await rm(join(imagesDir, id + '.' + oldExt), { force: true });
    }
  }
  return { src };
}

export const localEditor = {
  name: 'local-editor',
  hooks: {
    'astro:config:setup'({ command, updateConfig }) {
      if (command !== 'dev') return;
      const ignored = ['edits','museum','pixiv'].map(name => '**/content/'+name+'.json*')
        .concat(['edits','collection','pixiv'].map(name => '**/public/images/'+name+'/**'));
      updateConfig({ output: 'server', vite: { server: { watch: { ignored } } } });
    },
    'astro:server:setup'({ server }) {
      server.middlewares.use('/images', async (req, res, next) => {
        const file = /^\/((?:edits\/\d+|collection\/[a-f0-9]+(?:-preview)?|pixiv\/\d+_p\d+-[a-f0-9]+(?:-s)?)\.(jpg|png|gif|webp|avif))$/.exec(req.url.split('?')[0]);
        if (!file) return next();
        try {
          const bytes = await readFile(join('public/images', file[1]));
          res.writeHead(200, { 'Content-Type': mime[file[2]], 'Cache-Control': 'no-store' }).end(bytes);
        } catch (err) {
          next(err.code === 'ENOENT' ? undefined : err);
        }
      });

      let queue = Promise.resolve();
      let syncing = false;
      server.middlewares.use('/__edit', (req, res) => {
        const { host, origin } = req.headers;
        const reply = (status, data) => {
          res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(data));
        };
        const preview = req.method === 'GET' && legacy.get(req.url);
        if (req.method !== 'POST' && !preview) return reply(405, { error: '仅支持 POST。' });
        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
            !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host) || origin !== 'http://' + host) {
          return reply(403, { error: '请从本机开发地址编辑。' });
        }
        if (preview) {
          if (req.headers['sec-fetch-dest'] !== 'font') return reply(403, {error:'仅供本机字体预览。'});
          legacyPreview(preview).then(
            bytes => res.writeHead(200, {'Content-Type':'font/woff','Cache-Control':'no-store'}).end(bytes),
            err => { console.error(err); reply(500, {error: '旧编码字体预览失败。'}); },
          );
          return;
        }
        if (req.url === '/fonts') {
          res.setHeader('Cache-Control', 'no-store');
          installedFonts(req.headers['x-refresh-fonts'] === '1').then(
            list => reply(200, list),
            err => reply(err.status ?? 500, { error: err.message }),
          );
          return;
        }
        if (req.url === '/pixiv-sync') {
          if (req.headers['x-editor-page'] !== '/gallery/') return reply(400, { error:'请从美术馆同步收藏。' });
          if (syncing) return reply(409, { error:'正在同步 Pixiv 收藏，请等待完成。' });
          syncing = true;
          execFile(process.execPath, ['scripts/sync-pixiv.mjs'], { windowsHide:true }, (error, stdout) => {
            syncing = false;
            if (error) {
              console.error('同步 Pixiv 收藏失败', error);
              return reply(500, { error:'同步失败，请查看本地开发终端。' });
            }
            console.log(stdout.trim());
            reply(200, { ok:true });
          });
          return;
        }
        queue = queue.then(() => save(req, server)).then(
          result => reply(200, result),
          err => {
            if (!err.status) console.error(err);
            reply(err.status ?? 500, { error: err.status ? err.message : '保存失败，请检查项目文件是否可写。' });
          },
        );
      });
    },
  },
};
