import { rooms, mounts } from '../webgl/museum-plan';
import type { Artwork } from '../../data/collection';
import type { enterMuseum } from '../webgl/museum';
import { savedPosition, type GalleryPosition } from '../page-history';

let cleanup: (() => void) | undefined;
let currentPosition: (() => GalleryPosition) | undefined;

export const gallery = {
  position: () => currentPosition?.(),
  enter(replaceImage?: (id:string)=>void, replacePicture?: (id:string)=>void) {
    const room = document.querySelector<HTMLElement>('.art-room')!;
    const find = <T extends HTMLElement>(selector:string) => room.querySelector<T>(selector)!;
    const artworks: Artwork[] = JSON.parse(find('#gallery-collection').textContent!);
    const stage = find('.art-stage');
    const note = find<HTMLDetailsElement>('.art-note');
    const rail = find('.art-rail');
    const tabs = Array.from(rail.querySelectorAll('button'));
    const thumbs = tabs.map(tab=>tab.querySelector('img')!);
    const originals = new Map<string,HTMLImageElement>();
    const signature = find('.art-signature');
    const captions = Array.from(signature.querySelectorAll<HTMLElement>('[data-caption]'));
    const artists = signature.querySelectorAll<HTMLAnchorElement>('.art-credit');
    const numbers = room.querySelectorAll<HTMLElement>('.art-number b');
    const detail = find<HTMLDialogElement>('.art-detail');
    const credits = detail.querySelectorAll<HTMLAnchorElement>('.art-detail-credit');
    const picture = find<HTMLAnchorElement>('.art-detail-picture');
    const image = picture.querySelector('img')!;
    const viewport = find('.art-detail-scroll');
    const zoom = find<HTMLButtonElement>('[data-zoom]');
    const pages = find('.art-pages');
    const tour = find<HTMLButtonElement>('[data-explore]');
    const fallback = find<HTMLButtonElement>('.art-flat');
    const flat = fallback.querySelector('img')!;
    const plan = find<HTMLDialogElement>('#house-plan');
    const guide = find<HTMLButtonElement>('[data-guide]');
    const spring = find<HTMLButtonElement>('[data-spring]');
    const areas = Array.from(plan.querySelectorAll<HTMLButtonElement>('[data-area]'));
    const pins = Array.from(plan.querySelectorAll<SVGGElement>('[data-plan-pin]'));
    const drawing = find<HTMLElement>('.plan-viewport');
    const zoomButtons = Array.from(plan.querySelectorAll<HTMLButtonElement>('[data-plan-zoom]'));
    const events = new AbortController();
    const {signal} = events;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const params = new URLSearchParams(location.search);
    const id = params.get('art');
    const destination=rooms.findIndex(place=>place.key===params.get('room'));
    const startArea=destination<0 ? 2 : destination;
    const count = artworks.length;
    const saved = replaceImage ? undefined : savedPosition()?.gallery;
    const restored = artworks.findIndex(work=>work.id===saved?.id);
    const requested=artworks.findIndex(work=>work.id===id);
    const nearest=mounts.findIndex(art=>art.area===startArea);
    let active=restored>=0 ? restored : requested>=0 ? requested : nearest>=0 ? nearest : 0;
    let pendingArea:number|undefined;
    let pendingFocus=false;
    let page = 0;
    let museum: Awaited<ReturnType<typeof enterMuseum>> = null;
    currentPosition = () => ({
      id: artworks[active].id,
      view: museum?.position(),
      detailPage: detail.open ? page : undefined,
    });
    let lastWheel = -600, wheel = 0;
    const description = () => `${artists[active].textContent} · 第 ${active+1} 幅`;
    function original(src:string) {
      let item=originals.get(src);
      if (!item) {
        item=new Image();
        item.decoding='async';
        item.draggable=false;
        item.src=src;
        originals.set(src,item);
        if (originals.size>3) originals.delete(originals.keys().next().value!);
      }
      return item;
    }
    function preview(target:HTMLImageElement,index:number) {
      const source=thumbs[index];
      if (target.src===source.src && target.srcset===source.srcset) return;
      target.sizes=source.sizes;
      target.srcset=source.srcset;
      target.src=source.src;
    }
    function showFlatOriginal() {
      const art=artworks[active];
      const full=original(art.src);
      void full.decode().then(()=>{
        if (signal.aborted || artworks[active]!==art) return;
        flat.src=full.src;
        flat.removeAttribute('srcset');
      },()=>{ originals.delete(art.src); });
    }
    function visitArtist(index:number) {
      const link = artists[index];
      if (!link.href) return false;
      link.click();
      return true;
    }
    const busy = () => plan.open || detail.open || !!room.closest('[inert]') || !!document.querySelector('#collection-editor[open],#exhibition-editor[open]');
    const typing = (e:Event) => e.target instanceof Element && !!e.target.closest('select,[data-edit],#edit-tools,#edit-font-panel,#collection-editor,#exhibition-editor');

    function display(index:number, first=false) {
      const prev = active;
      active = index;
      if (!museum) onArea(mounts[active].area);
      const art = artworks[active];
      room.dataset.currentArt = art.id;
      if (!museum) {
        preview(flat,active);
        if (room.dataset.mode==='flat') showFlatOriginal();
        flat.alt = description();
        fallback.setAttribute('aria-label', replaceImage ? '替换画作' : art.url ? `访问 ${art.artist} 的主页` : '细看原作');
      }
      tabs[prev].setAttribute('aria-current','false');
      numbers[prev].hidden = captions[prev].hidden = true;
      tabs[active].setAttribute('aria-current','true');
      numbers[active].hidden = captions[active].hidden = false;
      if (!first) updateUrl('art',art.id);
      else updateEditLink();
      if (!reduced) signature.animate([
        { opacity:0, transform:'translateY(10px)', filter:'blur(4px)' },
        { opacity:1, transform:'none', filter:'blur(0)' },
      ], { duration:460, easing:'cubic-bezier(.19,.78,.2,1)' });
    }

    function updateEditLink() {
      if (!import.meta.env.DEV) return;
      const url=new URL(location.href);
      url.searchParams.set('edit','1');
      document.querySelector('[data-edit-page]')?.setAttribute('href',url.search);
    }
    function updateUrl(key:'room'|'art',value:string) {
      const url=new URL(location.href);
      if(url.searchParams.get(key)===value)return;
      url.searchParams.delete(key==='art' ? 'room':'art');
      url.searchParams.set(key,value);
      history.replaceState({...history.state,url:url.pathname+url.search},'',url);
      updateEditLink();
    }
    function onArea(area:number) {
      room.dataset.area=String(area);
      for (const el of [...areas,...pins]) {
        const here=Number(el.dataset.area??el.dataset.planPin)===area;
        el.setAttribute('aria-current',here?'location':'false');
      }
      spring.setAttribute('aria-current',area===8?'location':'false');
    }
    function visit(area:number) {
      plan.close();
      note.open=false;
      if (museum) museum.visit(area);
      else {pendingArea=area;pendingFocus=false;}
    }
    function choose(index:number) {
      pendingArea=undefined;
      pendingFocus=!museum;
      display((index+count)%count);
      museum?.go(active);
    }

    async function mount() {
      try {
        const {enterMuseum} = await import('../webgl/museum');
        await new Promise<void>(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
        if (signal.aborted) return;
        const target=active;
        room.dataset.arrival = requested>=0 || pendingFocus ? 'focus' : 'wide';
        const resume=restored>=0 && !pendingFocus ? saved?.view : undefined;
        pendingFocus=false;
        const view = await enterMuseum({
          room, stage, index:target, busy, routeSignal:signal, original,
          show:(i,keepView)=>{if(!pendingFocus)display(i,keepView);},
          inspect:openPicture, visitArtist, onArea, replacePicture, startArea, resume,
          onVisit:area=>updateUrl('room',rooms[area].key),
          replace:replaceImage ? i=>replaceImage(artworks[i].id) : undefined,
        });
        if (signal.aborted) { view?.dispose(); return; }
        museum = view;
        if (museum && pendingArea!==undefined) museum.visit(pendingArea);
        else if (museum && pendingFocus) museum.go(active);
        pendingFocus=false;
      } catch(error) {
        if (signal.aborted) return;
        console.error('三维展厅加载失败。',error);
      }
      room.dataset.mode = museum ? '3d' : 'flat';
      tour.hidden = !museum;
      if (!museum) showFlatOriginal();
      else {
        fallback.disabled=true;
        if (reduced) fallback.hidden=true;
        else fallback.animate([{opacity:1},{opacity:0}],{duration:360}).onfinish=()=>{fallback.hidden=true;};
      }
    }

    function setZoom(large:boolean) {
      viewport.classList.toggle('enlarged',large);
      zoom.setAttribute('aria-pressed',String(large));
      viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
      viewport.scrollTop = (viewport.scrollHeight - viewport.clientHeight) / 2;
    }
    function setSize(w:number,h:number) {
      picture.style.setProperty('--ratio',String(w/h));
      picture.style.setProperty('--natural',w+'px');
    }
    function showPage(index:number) {
      const art = artworks[active];
      const length = art.pages?.length || 1;
      page = (index+length)%length;
      const item = art.pages?.[page] ?? art;
      pages.hidden = length===1;
      pages.querySelector('span')!.textContent = (page+1)+' / '+length;
      image.alt = description()+(length>1?' · '+(page+1):'');
      if (item===art) preview(image,active);
      else { image.removeAttribute('srcset'); image.src=item.preview; }
      picture.replaceChildren(image);
      setSize(item.width,item.height);
      setZoom(false);
      const full=original(item.src);
      const selected=page;
      void full.decode().then(()=>{
        if(signal.aborted || !detail.open || artworks[active]!==art || page!==selected)return;
        full.alt=image.alt;
        if(replaceImage) full.dataset.editArt=art.id;
        picture.replaceChildren(full);
        setSize(full.naturalWidth,full.naturalHeight);
      },()=>{ originals.delete(item.src); });
    }
    function openPicture() {
      const art = artworks[active];
      if (art.url) picture.href = art.url;
      else picture.removeAttribute('href');
      credits.forEach((el,i)=>el.hidden=i!==active);
      if (replaceImage) image.dataset.editArt = art.id;
      if (replaceImage) detail.show();
      else detail.showModal();
      showPage(0);
      if (!reduced) picture.animate(
        [{transform:'scale(.9)',opacity:.45},{transform:'scale(1)',opacity:1}],
        {duration:420,easing:'cubic-bezier(.16,.74,.22,1)'}
      );
    }
    pages.querySelectorAll<HTMLButtonElement>('[data-page-step]').forEach(b=>
      b.addEventListener('click',()=>showPage(page+Number(b.dataset.pageStep)),{signal}));
    zoom.addEventListener('click',()=>setZoom(!viewport.classList.contains('enlarged')),{signal});
    find('[data-leave]').addEventListener('click',()=>detail.close(),{signal});
    viewport.addEventListener('click',event=>{ if(event.target===viewport) detail.close(); },{signal});
    guide.addEventListener('click',()=>{
      if(plan.open){plan.close();return;}
      note.open=false;
      for(const pin of pins){
        const label=areas.find(b=>b.dataset.area===pin.dataset.planPin)?.querySelector('span')?.textContent;
        if(label)pin.setAttribute('aria-label',label);
      }
      if(replaceImage)plan.show();
      else plan.showModal();
      guide.setAttribute('aria-expanded','true');
    },{signal});
    let magnification=0;
    function scalePlan(step:number) {
      const x=(drawing.scrollLeft+drawing.clientWidth/2)/drawing.scrollWidth;
      const y=(drawing.scrollTop+drawing.clientHeight/2)/drawing.scrollHeight;
      magnification=step;
      drawing.style.setProperty('--plan-width',(100+step*50)+'%');
      drawing.toggleAttribute('data-zoomed',step>0);
      for(const button of zoomButtons){
        button.disabled=Number(button.dataset.planZoom)<0 ? step===0 : step===4;
      }
      if(plan.open) {
        drawing.scrollLeft=x*drawing.scrollWidth-drawing.clientWidth/2;
        drawing.scrollTop=y*drawing.scrollHeight-drawing.clientHeight/2;
      }
    }
    for(const button of zoomButtons)button.addEventListener('click',()=>{
      scalePlan(magnification+Number(button.dataset.planZoom));
    },{signal});
    drawing.addEventListener('pointerdown',event=>{
      if(!magnification||event.pointerType!=='mouse'||event.button!==0||
          (event.target as Element).closest('[data-plan-pin]'))return;
      drawing.setPointerCapture(event.pointerId);
    },{signal});
    drawing.addEventListener('pointermove',event=>{
      if(event.pointerType!=='mouse'||!drawing.hasPointerCapture(event.pointerId))return;
      drawing.scrollLeft-=event.movementX;
      drawing.scrollTop-=event.movementY;
    },{signal});
    plan.addEventListener('close',()=>{
      guide.setAttribute('aria-expanded','false');
      if(magnification)scalePlan(0);
    },{signal});
    plan.addEventListener('click',e=>{
      if(e.target===plan || (e.target as Element).closest('[data-close-plan]'))plan.close();
    },{signal});
    spring.addEventListener('click',()=>visit(8),{signal});
    for(const btn of areas)btn.addEventListener('click',()=>visit(Number(btn.dataset.area)),{signal});
    for(const pin of pins){
      const move=()=>visit(Number(pin.dataset.planPin));
      pin.addEventListener('click',move,{signal});
      pin.addEventListener('keydown',event=>{
        if(event.code==='Enter'||event.code==='Space'){event.preventDefault();move();}
      },{signal});
    }
    tabs.forEach((tab,i)=>tab.addEventListener('click',()=>choose(i),{signal}));
    tour.addEventListener('click',()=>museum?.toggle(),{signal});
    find('[data-inspect]').addEventListener('click',openPicture,{signal});
    room.querySelectorAll<HTMLButtonElement>('[data-delta]').forEach(button=>{
      button.addEventListener('click',()=>choose(active+Number(button.dataset.delta)),{signal});
    });
    document.addEventListener('pointerdown',e=>{
      if(!note.contains(e.target as Node) && !typing(e)) note.open=false;
    },{signal});
    window.addEventListener('keydown',event=>{
      if(event.defaultPrevented || typing(event) || event.altKey || event.metaKey || event.ctrlKey) return;
      if(plan.open){if(event.key==='Escape')plan.close();return;}
      const step=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0;
      if(detail.open) {
        if(step && !pages.hidden) {event.preventDefault();showPage(page+step);}
        if(replaceImage && event.key==='Escape')detail.close();
        return;
      }
      if(busy() || room.hasAttribute('data-reading'))return;
      if(event.key==='Escape') {
        if(note.open) note.open=false;
        else if (!event.repeat && room.hasAttribute('data-walk') && !(history.state?.index>1)) choose(active);
      }
      if(step){event.preventDefault();choose(active+step);}
    },{signal});
    room.addEventListener('wheel',event=>{
      if(busy() || room.hasAttribute('data-reading') || typing(event) || note.open || event.ctrlKey)return;
      event.preventDefault();
      const now=performance.now();
      const delta=Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY;
      if(now-lastWheel<560)return;
      wheel+=delta*(event.deltaMode===1?16:1);
      if(Math.abs(wheel)>36){
        wheel=0;
        lastWheel=now;
        choose(active+Math.sign(wheel));
      }
    },{passive:false,signal});
    fallback.addEventListener('click',()=>{
      if (replaceImage) replaceImage(artworks[active].id);
      else if (!visitArtist(active)) openPicture();
    },{signal});
    display(active,true);
    if (restored>=0 && saved?.detailPage!==undefined) {
      openPicture();
      if (saved.detailPage) showPage(saved.detailPage);
    }
    void mount();
    cleanup=()=>{
      events.abort();
      museum?.dispose();
      for(const image of originals.values()) if(!image.complete)image.removeAttribute('src');
      originals.clear();
      if(detail.open) detail.close();
      if(plan.open)plan.close();
    };
  },
  leave() {
    cleanup?.();
    cleanup=undefined;
    currentPosition=undefined;
  },
};
