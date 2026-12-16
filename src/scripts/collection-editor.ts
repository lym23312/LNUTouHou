import type { Edits } from '../data/edits';
import type { Artwork } from '../data/collection';
import { artistProfile } from '../data/site';

const normalize = (query: string) => query.normalize('NFKC').trim().toLowerCase();
const matchQuery = (query: string) => {
  const terms = normalize(query).split(/\s+/);
  return (label: string) => {
    const text = normalize(label);
    return terms.every(term => text.includes(term));
  };
};
const slotNumber = (index: number) => String(index + 1).padStart(2, '0');

function setupHanging(
  library: Map<string, Artwork>, room: HTMLElement, saved: string[], label: (work: Artwork) => string, flush: () => Promise<boolean>,
) {
  const dialog = document.querySelector<HTMLDialogElement>('#exhibition-editor')!;
  const form = dialog.querySelector('form')!;
  const slots = Array.from(form.querySelectorAll<HTMLButtonElement>('[data-position]'));
  const search = form.querySelector('input')!;
  const count = form.querySelector('output')!;
  const grid = form.querySelector<HTMLElement>('.exhibition-grid')!;
  const empty = grid.querySelector('p')!;
  const message = form.querySelector<HTMLElement>('[role=status]')!;
  const undo = form.querySelector<HTMLButtonElement>('[data-exhibition-reset]')!;
  const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!;
  const cards = new Map<string, HTMLButtonElement>();
  let draft: string[];
  let selected: number;

  function paintSlots() {
    slots.forEach((button,i) => {
      const work = library.get(draft[i])!;
      button.dataset.area=button.closest('section')!.querySelector('h3')!.textContent!;
      button.setAttribute('aria-pressed', String(selected === i));
      button.setAttribute('aria-label', button.dataset.area+' '+slotNumber(i)+' 号展位，馆藏 '+label(work));
      button.querySelector('img')!.src = work.preview;
      button.lastElementChild!.textContent = label(work);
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
    message.textContent = target.dataset.area+'  ·  '+slotNumber(selected)+' 号展位　'+target.lastElementChild!.textContent;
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
    const matchesQuery = matchQuery(search.value);
    let matches = 0;
    for (const card of cards.values()) {
      card.hidden = !matchesQuery(card.querySelector('span')!.textContent!);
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
        const img = new Image();
        img.alt = work.title;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = work.preview;
        card.append(img,document.createElement('b'),document.createElement('span'));
        card.addEventListener('click',()=>choose(work.id));
        cards.set(work.id,card);
        grid.append(card);
      }
      card.querySelector('span')!.textContent = label(work);
    }
    if (added) grid.prepend(cards.get(added.id)!);
    search.value = '';
    filter();
    paintSlots();
    dialog.showModal();
    slots[selected].scrollIntoView({block:'nearest',inline:'nearest'});
    if (added) message.textContent = '已入藏　'+label(added);
  }

  slots.forEach((button,i) => button.addEventListener('click',()=>{
    selected = i;
    paintSlots();
  }));
  undo.addEventListener('click',()=>{ draft=saved.slice(); paintSlots(); });
  search.addEventListener('input',filter);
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
  const exhibited: Artwork[] = JSON.parse(document.querySelector('#gallery-collection')!.textContent!);
  const displayed = exhibited.map(work => work.id);
  const numbers = new Map(works.map((work,i)=>[work.id,slotNumber(i)]));
  const artistName = (work: Artwork) => fields[work.field+'.role']?.text ?? work.artist;
  const label = (work: Artwork) => '#'+numbers.get(work.id)+'　'+artistName(work);
  setupHanging(library,room,displayed,label,flush);
  const originals: Artwork[] = JSON.parse(dialog.dataset.originals!);
  const form = dialog.querySelector('form')!;
  const artist = form.querySelector<HTMLInputElement>('[name=artist]')!;
  const profile = form.querySelector<HTMLInputElement>('[name=url]')!;
  const restore = form.querySelector<HTMLButtonElement>('[data-restore-original]')!;
  const lookup = form.querySelector<HTMLElement>('.collection-lookup')!;
  const query = form.querySelector<HTMLInputElement>('#collection-query')!;
  const results = form.querySelector<HTMLElement>('.collection-results')!;
  const upload = form.querySelector<HTMLButtonElement>('.collection-file')!;
  const picker = form.querySelector<HTMLInputElement>('#collection-file')!;
  const preview = upload.querySelector('img')!;
  const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const message = form.querySelector<HTMLElement>('footer [role=status]')!;
  const url = new URL(location.href);
  let managed = library.get(url.searchParams.get('manage') ?? '');
  let current: Artwork | undefined;
  let reference: Artwork | undefined;
  let original: Artwork | undefined;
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
    artist.value = work ? artistName(work) : artistProfile.name;
    profile.value = work?.url ?? artistProfile.url;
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
  restore.addEventListener('click', () => {
    if (original) useWork(original);
  });

  async function pickFile(file: File) {
    const seq = ++request;
    submit.disabled = true;
    message.textContent = '';
    try {
      await validatePicture(file);
      if (seq !== request) return;
      reference = undefined;
      image = file;
      showPreview('');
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
    lookup.hidden = !current || !displayed.includes(current.id);
    original = current ? originals.find(work=>work.id==='original-'+id) : undefined;
    restore.hidden = !original;
    submit.disabled = false;
    fill(current);
    dialog.showModal();
  }
  tools.querySelector('[data-art-add]')!.addEventListener('click', () => open());
  tools.querySelector('[data-art-edit]')!.addEventListener('click', () => open(room.dataset.currentArt));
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
    managed = undefined;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = '';
    image = undefined;
    picker.value = '';
  });

  function searchLibrary() {
    const matchesQuery = matchQuery(query.value);
    results.replaceChildren();
    results.hidden = false;
    const matches = works.filter(item => item!==current && matchesQuery(label(item)));
    for (const work of matches) {
      const button = document.createElement('button');
      button.type = 'button';
      const thumb = new Image();
      thumb.alt = work.title;
      thumb.loading = 'lazy';
      thumb.src = work.preview;
      button.append(thumb, label(work));
      button.addEventListener('click', () => useWork(work));
      results.append(button);
    }
    if (!matches.length) results.textContent = '没有匹配的馆藏';
  }
  query.addEventListener('focus', searchLibrary);
  query.addEventListener('click', () => { if (results.hidden) searchLibrary(); });
  query.addEventListener('input', searchLibrary);
  query.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (results.hidden) searchLibrary();
      else results.querySelector('button')?.click();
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
    if (!image && !reference && !current) {
      message.textContent = '请上传图片。';
      return;
    }
    if (!/^https:\/\/(?:www\.)?pixiv\.net\/(?:[a-z]{2}\/)?users\/\d+\/?$/i.test(profile.value.trim())) {
      message.textContent = '请填写画师的 Pixiv 主页网址。';
      profile.focus();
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
      if (current && current===managed) {
        location.replace('/press/?edit=1');
        return;
      }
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
  if (managed) {
    const id = managed.id;
    url.searchParams.delete('manage');
    if (displayed.includes(id)) url.searchParams.set('art',id);
    history.replaceState(history.state,'',url);
    queueMicrotask(()=>open(id));
  }
  return (id:string, file?:File) => {
    open(id);
    if (file) void pickFile(file);
    else browse();
  };
}
