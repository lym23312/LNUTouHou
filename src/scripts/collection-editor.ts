import type { Edits } from '../data/edits';
import type { Artwork } from '../data/collection';

function pixivId(value: string) {
  return /^(?:https?:\/\/(?:www\.)?pixiv\.net\/(?:[a-z]{2}\/)?artworks\/)?(\d+)(?:[/?#].*)?$/i.exec(value.trim())?.[1];
}

const normalize = (query: string) => query.normalize('NFKC').toLowerCase();
const searchable = (work: Artwork) => normalize([
  work.title, work.artist, work.id, work.pixivId, ...work.tags, ...(work.originalTags ?? []),
].join(' '));
const slotNumber = (index: number) => String(index + 1).padStart(2, '0');

function setupHanging(
  library: Map<string, Artwork>, room: HTMLElement, fields: Edits['fields'], flush: () => Promise<boolean>,
) {
  const dialog = document.querySelector<HTMLDialogElement>('#exhibition-editor')!;
  const form = dialog.querySelector('form')!;
  const slots = Array.from(form.querySelectorAll<HTMLButtonElement>('[data-position]'));
  const search = form.querySelector('input')!;
  const source = form.querySelector('select')!;
  const count = form.querySelector('output')!;
  const grid = form.querySelector<HTMLElement>('.exhibition-grid')!;
  const empty = grid.querySelector('p')!;
  const message = form.querySelector<HTMLElement>('[role=status]')!;
  const undo = form.querySelector<HTMLButtonElement>('[data-exhibition-reset]')!;
  const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!;
  const exhibited: Artwork[] = JSON.parse(document.querySelector('#gallery-collection')!.textContent!);
  const saved = exhibited.map(work => work.id);
  const cards = new Map<string, HTMLButtonElement>();
  const titles = (work: Artwork) => fields[work.field+'.title']?.text ?? work.title;
  const artists = (work: Artwork) => fields[work.field+'.role']?.text ?? work.artist;
  let draft: string[];
  let selected: number;

  function paintSlots() {
    slots.forEach((button,i) => {
      const work = library.get(draft[i])!;
      button.dataset.area=button.closest('section')!.querySelector('h3')!.textContent!;
      button.setAttribute('aria-pressed', String(selected === i));
      button.setAttribute('aria-label', button.dataset.area+' '+slotNumber(i)+' · '+titles(work));
      button.querySelector('img')!.src = work.preview;
      button.lastElementChild!.textContent = titles(work);
    });
    for (const [id,button] of cards) {
      const slot = draft.indexOf(id);
      const marker = button.querySelector('b')!;
      marker.hidden = slot === -1;
      marker.textContent = slot === -1 ? '' : slotNumber(slot);
      button.setAttribute('aria-pressed',String(slot === selected));
    }
    undo.disabled = submit.disabled = draft.every((id,i)=>id===saved[i]);
    const target = slots[selected];
    message.textContent = target.dataset.area+'  ·  '+slotNumber(selected)+'　'+target.lastElementChild!.textContent;
  }

  function choose(id: string) {
    const previous = draft.indexOf(id);
    if (previous === selected) return;
    if (previous !== -1) draft[previous] = draft[selected];
    draft[selected] = id;
    paintSlots();
    if (previous !== -1) message.textContent = '已交换 '+slotNumber(selected)+' 和 '+slotNumber(previous)+' 号展位';
  }

  function filter() {
    const value = normalize(search.value.trim());
    const terms = (pixivId(value) ?? value).split(/\s+/);
    let matches = 0;
    for (const card of cards.values()) {
      card.hidden = !!source.value && source.value!==card.dataset.source ||
        !terms.every(term=>card.dataset.terms!.includes(term));
      if (!card.hidden) matches++;
    }
    empty.hidden = matches > 0;
    count.value = matches+' 件';
    grid.scrollTop = 0;
  }

  function open(added?: Artwork) {
    draft = saved.slice();
    selected = Math.max(0, saved.indexOf(room.dataset.currentArt!));
    for (const work of library.values()) {
      let card = cards.get(work.id);
      if (!card) {
        card = document.createElement('button');
        card.type = 'button';
        card.dataset.source = work.src.startsWith('/images/collection/') ? 'local' : work.source;
        const img = new Image();
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = work.preview;
        card.append(img,document.createElement('b'),document.createElement('span'),document.createElement('small'));
        card.addEventListener('click',()=>choose(work.id));
        cards.set(work.id,card);
        grid.append(card);
      }
      const title = titles(work), artist = artists(work);
      card.querySelector('span')!.textContent = title;
      card.querySelector('small')!.textContent = artist;
      card.title = title+' · '+artist;
      card.dataset.terms = searchable({...work,title,artist});
    }
    if (added) grid.prepend(cards.get(added.id)!);
    search.value = '';
    source.value = added ? 'local' : '';
    filter();
    paintSlots();
    dialog.showModal();
    slots[selected].scrollIntoView({block:'nearest',inline:'nearest'});
    if (added) message.textContent = '已入藏　'+added.title+'　·　选择展位和画作后保存';
  }

  slots.forEach((button,i) => button.addEventListener('click',()=>{
    selected = i;
    paintSlots();
  }));
  undo.addEventListener('click',()=>{ draft=saved.slice(); paintSlots(); });
  search.addEventListener('input',filter);
  source.addEventListener('change',filter);
  search.addEventListener('keydown',event=>{
    if (event.key==='Enter' && !event.isComposing) event.preventDefault();
  });
  document.querySelector('[data-exhibition-open]')!.addEventListener('click',()=>open());
  form.querySelector('[data-exhibition-close]')!.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel', event=>{if (form.inert) event.preventDefault();});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (submit.disabled) return;
    form.inert = true;
    message.textContent = '保存中';
    try {
      if (!await flush()) throw new Error('请先保存页面中尚未提交的文字。');
      const res = await fetch('/__edit/display',{
        method:'POST', headers:{'Content-Type':'application/json','X-Editor-Page':'/gallery/'},
        body:JSON.stringify({display:draft}),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      location.assign('/gallery/?edit=1&art='+encodeURIComponent(draft[selected]));
    } catch (err) {
      form.inert = false;
      message.textContent = err instanceof TypeError ? '无法连接本机服务。' : (err as Error).message;
    }
  });
  const url = new URL(location.href);
  const added = library.get(url.searchParams.get('added') ?? '');
  if (added) {
    url.searchParams.delete('added');
    history.replaceState(history.state,'',url);
    queueMicrotask(()=>open(added));
  }
}

export function setupCollectionEditor(
  fields: Edits['fields'], flush: () => Promise<boolean>, validatePicture: (file: File) => Promise<void>,
) {
  const room = document.querySelector<HTMLElement>('.art-room')!;
  const tools = document.querySelector<HTMLElement>('#collection-actions')!;
  const dialog = document.querySelector<HTMLDialogElement>('#collection-editor')!;
  const works: Artwork[] = JSON.parse(document.querySelector('#collection-library')!.textContent!);
  const library = new Map(works.map(work => [work.id,work]));
  setupHanging(library,room,fields,flush);
  works.push(...JSON.parse(dialog.dataset.originals!));
  const pixiv = new Map(works.filter(work => work.source === 'pixiv' && !work.id.startsWith('local-'))
    .map(work => [work.pixivId ?? work.id,work]));
  const form = dialog.querySelector('form')!;
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const query = form.querySelector<HTMLInputElement>('#collection-query')!;
  const results = form.querySelector<HTMLElement>('.collection-results')!;
  const upload = form.querySelector<HTMLButtonElement>('.collection-file')!;
  const picker = form.querySelector<HTMLInputElement>('#collection-file')!;
  const preview = upload.querySelector('img')!;
  const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const message = form.querySelector<HTMLElement>('footer [role=status]')!;
  const sync = form.querySelector<HTMLButtonElement>('[data-sync-pixiv]')!;
  const syncMessage = form.querySelector<HTMLElement>('.collection-sync')!;
  let current: Artwork | undefined;
  let reference: Artwork | undefined;
  let image: File | undefined;
  let objectUrl = '';
  let request = 0;

  document.querySelector('#edit-tools .edit-main')!.after(tools);
  tools.hidden = false;

  function showPreview(url: string) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = image ? URL.createObjectURL(image) : '';
    if (objectUrl || url) preview.src = objectUrl || url;
    else preview.removeAttribute('src');
    preview.hidden = !objectUrl && !url;
    upload.querySelector('span')!.textContent = preview.hidden ? '本机上传' : '更换图片';
  }

  function fill(work?: Artwork) {
    field('title').value = work ? fields[work.field + '.title']?.text ?? work.title : '';
    field('artist').value = work ? fields[work.field + '.role']?.text ?? work.artist : '';
    field('url').value = work?.url ?? '';
    field('tags').value = work?.tags.join('，') ?? '';
    results.hidden = true;
    query.value = '';
    message.textContent = '';
    showPreview(work?.preview ?? '');
  }

  function useWork(work: Artwork) {
    ++request;
    reference = work;
    image = undefined;
    fill(work);
    submit.disabled = false;
  }
  function fromURL() {
    if (!current && !image) return;
    if (field('url').value.trim() === (reference ?? current)?.url) return;
    const id = pixivId(field('url').value);
    const match = id && pixiv.get(id);
    if (match && match !== reference) {
      reference = match;
      fill(match);
    } else if (match) {
      field('url').value = match.url;
    }
  }
  field('url').addEventListener('change', fromURL);

  async function pickFile(file: File) {
    const seq = ++request;
    submit.disabled = true;
    message.textContent = '';
    try {
      await validatePicture(file);
      if (seq !== request) return;
      const id = /^(\d+)(?:_p\d+)?(?:_master\d+|-[\da-f]{10}(?:-s)?)?\.[a-z\d]+$/i.exec(file.name)?.[1];
      reference = id ? pixiv.get(id) : undefined;
      image = file;
      fill(reference);
      if (!reference) field('title').value = file.name.replace(/\.[^.]+$/, '');
    } catch (err) {
      if (seq === request) message.textContent = (err as Error).message;
    } finally {
      if (seq === request) submit.disabled = false;
    }
  }

  function browse() {
    picker.value = '';
    picker.click();
  }
  function open(id?: string) {
    current = id ? library.get(id) : undefined;
    reference = undefined;
    image = undefined;
    dialog.querySelector('h2')!.textContent = current ? '编辑资料' : '新增画作';
    submit.textContent = current ? '保存资料' : '添加画作';
    query.closest<HTMLElement>('.collection-lookup')!.hidden = !current;
    submit.disabled = false;
    fill(current);
    dialog.showModal();
  }
  tools.querySelector('[data-art-add]')!.addEventListener('click', () => open());
  tools.querySelector('[data-art-edit]')!.addEventListener('click', () => open(room.dataset.currentArt));
  sync.addEventListener('click', async () => {
    sync.disabled = true;
    syncMessage.hidden = false;
    syncMessage.textContent = '正在同步 Pixiv 收藏…';
    try {
      const response = await fetch('/__edit/pixiv-sync', {
        method:'POST', headers:{'X-Editor-Page':'/gallery/'},
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      syncMessage.textContent = '同步完成，刷新页面查看最新收藏。';
    } catch (err) {
      syncMessage.textContent = err instanceof TypeError ? '无法连接本机服务。' : (err as Error).message;
    } finally {
      sync.disabled = false;
    }
  });
  upload.addEventListener('click', browse);
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    if (file) void pickFile(file);
  });
  upload.addEventListener('dragover', event => event.preventDefault());
  upload.addEventListener('drop', event => {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (file) void pickFile(file);
  });
  dialog.querySelector('[data-art-close]')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    ++request;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = '';
    image = undefined;
    picker.value = '';
  });

  query.addEventListener('input', () => {
    const term = normalize(query.value.trim());
    results.replaceChildren();
    results.hidden = !term;
    if (!term) return;
    const id = pixivId(term);
    const exact = id && pixiv.get(id);
    if (exact) {
      useWork(exact);
      return;
    }
    const matches = works.filter(item => searchable(item).includes(term));
    for (const work of matches) {
      const button = document.createElement('button');
      button.type = 'button';
      const thumb = new Image();
      thumb.alt = '';
      thumb.loading = 'lazy';
      thumb.src = work.preview;
      button.append(thumb, work.title + ' · ' + work.artist);
      button.addEventListener('click', () => useWork(work));
      results.append(button);
    }
    if (!matches.length) results.textContent = '收藏中未找到匹配的作品';
  });
  query.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      results.querySelector('button')?.click();
    } else if (e.key === 'Escape' && !results.hidden) {
      e.preventDefault();
      results.hidden = true;
    }
  });
  form.addEventListener('focusin', event => {
    if (!(event.target as Element).closest('.collection-lookup')) results.hidden = true;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    fromURL();
    if (!image && !reference && !current) {
      message.textContent = '请上传图片或选择馆藏作品。';
      return;
    }
    if (field('url').value && !/^https?:\/\//i.test(field('url').value)) {
      message.textContent = '请填写完整的作品网址。';
      return;
    }
    const data = new FormData(form);
    if (current) data.set('id', current.id);
    if (reference) data.set('reference',reference.id);
    if (image) data.set('image',image);
    submit.disabled = true;
    message.textContent = '保存中';
    form.inert = true;
    try {
      if (!await flush()) throw new Error('请先保存页面中尚未提交的文字。');
      const response = await fetch('/__edit/collection', {
        method:'POST', body:data, headers:{'X-Editor-Page':'/gallery/'},
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      const next = new URL('/gallery/?edit=1',location.origin);
      next.searchParams.set('art', current ? result.id : room.dataset.currentArt!);
      if (!current) next.searchParams.set('added',result.id);
      location.assign(next.href);
    } catch (err) {
      message.textContent = err instanceof TypeError ? '无法连接本机服务。' : (err as Error).message;
      form.inert = false;
      submit.disabled = false;
    }
  });
  dialog.addEventListener('cancel', event => {
    if (form.inert) event.preventDefault();
  });
  return (id:string, file?:File) => {
    open(id);
    if (file) void pickFile(file);
    else browse();
  };
}
