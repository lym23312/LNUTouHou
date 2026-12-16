import { fieldStyle, type Edits, type TextEdit } from '../data/edits';
import { pictures } from '../data/pictures';
import { setupFontPicker } from './editor-fonts';

const toolbar = document.querySelector<HTMLElement>('#edit-tools')!;
const fields: Edits['fields'] = JSON.parse(toolbar.dataset.fields!);
const input = (id: string) => toolbar.querySelector<HTMLInputElement>(id)!;
const page = toolbar.querySelector<HTMLSelectElement>('#edit-page')!;
const scale = input('#edit-scale');
const textInput = input('#edit-text');
const color = input('#edit-color');
const hex = input('#edit-hex');
const picker = input('#edit-file');
const restore = toolbar.querySelector<HTMLButtonElement>('#edit-restore')!;
const preview = toolbar.querySelector<HTMLButtonElement>('#edit-preview')!;
const menuMode = new URLSearchParams(location.search).has('menu');
const scope = menuMode ? 'menu' : toolbar.dataset.page!;
const format = document.querySelector<HTMLElement>('#edit-format')!;
const status = document.querySelector<HTMLElement>('#edit-status')!;
const error = document.querySelector<HTMLElement>('#edit-error')!;
const mediaSelector = 'img[data-picture], [data-edit-picture], [data-edit-art]';
let chooseArtwork: ((id:string,file?:File)=>void) | undefined;
const root = document.querySelector<HTMLElement>('#swup')!;
const setHeight = () => document.documentElement.style.setProperty(
  '--edit-height', Math.ceil(toolbar.offsetHeight + parseFloat(getComputedStyle(toolbar).bottom) + 10) + 'px'
);
new ResizeObserver(setHeight).observe(toolbar);
setHeight();
type Change = { id: string; value: TextEdit } | { picture: string; file: File };
const pending = new Map<string, Change>();
let saving: Promise<boolean> | undefined;
let timeout: number;
let active: HTMLElement | null = null;
const selectFont = setupFontPicker(toolbar, font => {
  if (active) changeField(active, {font});
});

function report(state: 'saving' | 'saved' | 'error', message?: string) {
  status.dataset.state = state;
  status.textContent = { saving: '保存中', saved: '已保存', error: '未保存' }[state];
  error.hidden = !message;
  error.querySelector('button')!.hidden = !pending.size;
  error.querySelector('span')!.textContent = message ?? '';
}

class InvalidPicture extends Error {}

async function validatePicture(file: File) {
  if (file.size > 25 * 1024 * 1024 || !picker.accept.split(',').includes(file.type)) {
    throw new InvalidPicture('请选择 25 MB 以内的 JPG、PNG、WebP、GIF 或 AVIF 图片。');
  }
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
  } catch {
    throw new InvalidPicture('无法读取这张图片，请选择其他文件。');
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

async function save(change: Change) {
  const image = 'picture' in change;
  if (image) await validatePicture(change.file);
  const response = await fetch(image ? `/__edit/picture/${change.picture}` : '/__edit/text', {
    method: 'POST',
    body: image ? change.file : JSON.stringify(change),
    headers: { 'Content-Type': image ? change.file.type : 'application/json', 'X-Editor-Page':scope },
  });
  const data = await response.json();
  if (image && [404, 413, 415].includes(response.status)) throw new InvalidPicture(data.error);
  if (!response.ok) throw new Error(data.error);
  if (image) {
    document.querySelectorAll<HTMLImageElement>('img[data-picture]').forEach(el => {
      if (el.dataset.picture === change.picture) el.src = data.src;
    });
    document.dispatchEvent(new CustomEvent('picture-saved', {detail:{id:change.picture,src:data.src}}));
  }
}

async function drain() {
  report('saving');
  let rejected = '';
  while (pending.size) {
    const [key, change] = pending.entries().next().value!;
    try {
      await save(change);
    } catch (err) {
      if (pending.get(key) !== change) continue;
      if (err instanceof InvalidPicture) rejected = err.message;
      else {
        report('error', err instanceof TypeError ? '无法连接本地开发服务，请检查服务是否运行。' : (err as Error).message);
        return false;
      }
    }
    if (pending.get(key) === change) pending.delete(key);
  }
  if (rejected) {
    report('error', rejected);
    return false;
  }
  report('saved');
  return true;
}

function flush() {
  clearTimeout(timeout);
  if (saving) return saving;
  if (!pending.size) return Promise.resolve(true);
  saving = drain().finally(() => { saving = undefined; });
  return saving;
}

function queue(change: Change) {
  const image = 'picture' in change;
  pending.set(image ? `image:${change.picture}` : change.id, change);
  report('saving');
  clearTimeout(timeout);
  if (image) void flush();
  else timeout = window.setTimeout(flush, 300);
}

error.querySelector('button')!.addEventListener('click', () => void flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });
window.addEventListener('beforeunload', event => {
  if (!pending.size) return;
  void flush();
  event.preventDefault();
  event.returnValue = true;
});

if (menuMode) {
  page.value = 'menu';
  document.documentElement.setAttribute('data-edit-menu', '');
  document.getElementById('mobile-menu')!.setAttribute('data-open', '');
  document.querySelector<HTMLElement>('.l-header__logo')!.inert = true;
  root.inert = true;
}
const currentPage = page.value;
page.addEventListener('change', async () => {
  const path = page.value;
  if (!await flush()) {
    page.value = currentPage;
    return;
  }
  location.assign(path === 'menu' ? location.pathname + '?edit=1&menu=1' : path + '?edit=1');
});
preview.addEventListener('click', async () => {
  const url = new URL(location.href);
  url.searchParams.delete('edit');
  url.searchParams.delete('menu');
  if (await flush()) location.assign(url.href);
});

restore.addEventListener('click', async () => {
  const containers = menuMode ? ['#mobile-menu', '.l-header__menu'] : ['#swup', '.l-header__logo', '.l-header__nav'];
  const match = (selector:string) => document.querySelectorAll<HTMLElement>(
    containers.map(container=>container+' '+selector).join(',')
  );
  const ids = Array.from(match('[data-edit]'), el=>el.dataset.edit!);
  const slots = Array.from(match('img[data-picture]'), el=>el.dataset.picture!);
  restore.disabled = page.disabled = preview.disabled = true;
  selectField(null);
  document.body.inert = true;
  try {
    if (!await flush()) return;
    report('saving');
    const result = await fetch('/__edit/restore', {
      method:'POST', headers:{'Content-Type':'application/json','X-Editor-Page':scope},
      body:JSON.stringify({fields:[...new Set(ids)],pictures:[...new Set(slots)]}),
    });
    if (!result.ok) throw new Error((await result.json()).error);
    location.reload();
  } catch (err) {
    report('error', err instanceof TypeError ? '无法连接本机服务。' : (err as Error).message);
  } finally {
    document.body.inert = false;
    restore.disabled = page.disabled = preview.disabled = false;
  }
});

function fieldText(el: HTMLElement) {
  return el instanceof HTMLInputElement ? el.value : el.textContent ?? '';
}

function updateControls() {
  if (!active) return;
  const value = fields[active.dataset.edit!] ?? {};
  selectFont(value.font);
  scale.value = String(value.scale ?? 100);
  const rgb = getComputedStyle(active).color.match(/\d+/g)!;
  color.value = value.color ?? '#' + rgb.slice(0, 3).map(n => Number(n).toString(16).padStart(2, '0')).join('');
  hex.value = color.value.toUpperCase();
}

function selectField(el: HTMLElement | null) {
  active?.removeAttribute('data-selected');
  active = el;
  active?.setAttribute('data-selected', '');
  format.hidden = !active;
  toolbar.toggleAttribute('data-formatting',!!active);
  textInput.hidden = !el?.hasAttribute('data-single');
  if (el && !textInput.hidden) textInput.value = fieldText(el);
  updateControls();
}

function changeField(el: HTMLElement, patch: TextEdit) {
  const id = el.dataset.edit!;
  const value = fields[id] = { ...fields[id], ...patch };
  for (const other of document.querySelectorAll<HTMLElement>(`[data-edit="${id}"],[data-mirror="${id}"]`)) {
    if (other !== el && patch.text !== undefined) {
      if (other instanceof HTMLInputElement) other.value = patch.text;
      else other.textContent = patch.text;
    }
    other.style.cssText = fieldStyle(value) ?? '';
  }
  if (id.startsWith('about.identity.')) el.dispatchEvent(new Event('identity-change',{bubbles:true}));
  if (id === 'home.title') el.dispatchEvent(new Event('headline-change'));
  queue({ id, value });
}

function textTarget(event:Event) {
  return (event.target as Element).closest<HTMLElement>('[data-edit]');
}
document.addEventListener('focusin', event => {
  const el=textTarget(event);
  if(el) selectField(el);
});
document.addEventListener('focusout', event => { if (textTarget(event)) void flush(); });
function readField(event:Event) {
  const el = textTarget(event);
  if(!el || (event as InputEvent).isComposing) return;
  const raw = fieldText(el).replace(/\n+$/, '');
  const text = el.hasAttribute('data-single') ? raw.replace(/\n+/g, ' ') : raw;
  if (el===active && !textInput.hidden) textInput.value=text;
  changeField(el, { text });
}
document.addEventListener('input',readField);
document.addEventListener('compositionend',readField);
function writeText(event: Event) {
  if (!active || (event as InputEvent).isComposing) return;
  if (active instanceof HTMLInputElement) active.value = textInput.value;
  else active.textContent = textInput.value;
  changeField(active, {text:textInput.value});
}
textInput.addEventListener('input', writeText);
textInput.addEventListener('compositionend', writeText);
textInput.addEventListener('focus', () => textInput.select());
textInput.addEventListener('blur', () => void flush());
textInput.addEventListener('keydown', event=>{
  if (!event.isComposing && (event.key==='Enter'||event.key==='Escape')) {
    event.preventDefault();
    textInput.blur();
    selectField(null);
  }
});
document.addEventListener('keydown', event => {
  const el=textTarget(event);
  if (!el || event.isComposing) return;
  if (event.key === 'Escape' || (event.key === 'Enter' && el.hasAttribute('data-single'))) {
    event.preventDefault();
    el.blur();
    selectField(null);
  }
});

document.addEventListener('pointerdown', event => {
  if (!(event.target as Element).closest('[data-edit], #edit-tools')) {
    if (document.activeElement === scale) scale.blur();
    selectField(null);
  }
});
function setScale(n: number) {
  if (!active) return;
  const next = Math.min(300, Math.max(50, Math.round(n)));
  scale.value = String(next);
  changeField(active, { scale: next === 100 ? undefined : next });
}
scale.addEventListener('input', () => {
  if (scale.value && scale.validity.valid) setScale(scale.valueAsNumber);
});
scale.addEventListener('change', () => {
  if (!scale.value || !scale.validity.valid) setScale(Number(scale.value) || 100);
});
scale.addEventListener('keydown', event => { if (event.key === 'Enter') scale.blur(); });
document.querySelector('#edit-smaller')!.addEventListener('click', () => setScale(Number(scale.value) - 10));
document.querySelector('#edit-larger')!.addEventListener('click', () => setScale(Number(scale.value) + 10));
color.addEventListener('input', () => {
  hex.value = color.value.toUpperCase();
  if (active) changeField(active, { color: color.value });
});
hex.addEventListener('input', () => {
  const value = hex.value.trim().replace(/^#/, '');
  if (!active || !/^[\da-f]{6}$/i.test(value)) return;
  color.value = '#' + value;
  changeField(active, { color: color.value });
});
hex.addEventListener('blur', updateControls);
hex.addEventListener('keydown', event => { if (event.key === 'Enter') hex.blur(); });
document.querySelector('#edit-reset')!.addEventListener('click', () => {
  if (!active) return;
  changeField(active, { color: undefined, scale: undefined, font: undefined });
  updateControls();
});

let uploadTarget = '';
function choosePicture(id: string) {
  uploadTarget = id;
  picker.value = '';
  picker.click();
}
picker.addEventListener('change', () => {
  const file = picker.files?.[0];
  if (file) queue({ picture: uploadTarget, file });
});
document.addEventListener('click', event => {
  if (event.defaultPrevented) return;
  const target = event.target as Element;
  const el = target.closest<HTMLElement>(mediaSelector);
  if (el) {
    event.preventDefault();
    event.stopPropagation();
    if (el.dataset.editArt) chooseArtwork?.(el.dataset.editArt);
    else choosePicture(el.dataset.editPicture ?? el.dataset.picture!);
    return;
  }
  const editorLink = target.closest<HTMLAnchorElement>('a[data-edit-link]');
  if (editorLink && !target.closest('[data-edit]')) {
    event.preventDefault();
    event.stopPropagation();
    void flush().then(saved=>{if (saved) location.assign(editorLink.href);});
    return;
  }
  if (target.closest('a, [data-edit]')) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);

for (const el of document.querySelectorAll<HTMLImageElement>('img[data-picture]')) {
  const slot = Object.values(pictures).find(p => String(p.n) === el.dataset.picture);
  el.setAttribute('role','button');
  el.setAttribute('aria-label', '替换' + (el.alt || slot?.where || '图片'));
  el.tabIndex=0;
  el.draggable=false;
}
document.addEventListener('keydown',event=>{
  if ((event.key==='Enter' || event.key===' ') && (event.target as Element).matches(mediaSelector)) {
    event.preventDefault();
    (event.target as HTMLElement).click();
  }
});
for(const type of ['dragover','dragleave','drop'] as const){
  document.addEventListener(type,event=>{
    const el=(event.target as Element).closest<HTMLElement>(mediaSelector);
    if(!el) return;
    event.preventDefault();
    el.toggleAttribute('data-drag',type==='dragover');
    const file = event.dataTransfer?.files[0];
    if (type==='drop' && file) {
      if (el.dataset.editArt) chooseArtwork?.(el.dataset.editArt,file);
      else queue({picture:el.dataset.editPicture ?? el.dataset.picture!,file});
    }
  });
}

if (!menuMode) switch(root.dataset.swupRoute) {
  case 'contact': void import('./pages/contact').then(m=>m.setupGreeting()); break;
  case 'index': void import('./pages/home').then(m=>m.setupHomeEditor(root)); break;
  case 'book': void import('./pages/book').then(m=>m.setupBookEditor(root)); break;
  case 'gallery':
    void Promise.all([import('./pages/gallery'), import('./collection-editor')]).then(([{ gallery }, { setupCollectionEditor }])=>{
      chooseArtwork = setupCollectionEditor(fields,flush,validatePicture);
      gallery.enter(chooseArtwork,choosePicture);
    });
    break;
  case 'works': void import('./pages/works').then(m=>m.works.enter()); break;
  case 'about':
    void import('./webgl/about-principles').then(m=>m.startAboutPrinciples());
    void import('./webgl/about-layers').then(m=>m.startAboutLayers());
    break;
  case 'service': void import('./pages/service').then(m=>m.service.enter()); break;
}
