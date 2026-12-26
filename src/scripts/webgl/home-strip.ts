import {
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  TextureLoader,
  Vector2,
  WebGLRenderer,
  MathUtils,
} from 'three';
import { gsap } from '../gsap';
import { pictureNumber, pictureSrc, type PictureKey } from '../../data/pictures';
import { createFrameLimiter } from './frame-limiter';
import { textureAspect, textureFromPicture } from './picture-texture';

interface Slide {
  title: string;
  image: PictureKey;
  gallery: PictureKey[];
  href: string;
}

interface IntroOptions {
  initialSlide?: number;
  editing?: boolean;
  revisit?: boolean;
}

const FOV = 60;

const vertexShader = `
  uniform float uBend;
  uniform float uBaseBend;
  uniform float uDepth;
  uniform vec2 uAreaWorld;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    float side = clamp((world.x - uAreaWorld.x) / uAreaWorld.y, -1.0, 1.0);
    world.z -= (uBaseBend + abs(uBend)) * uDepth * side * side;
    world.z += uBend * uDepth * 0.5 * side;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = `
  uniform sampler2D uTex;
  uniform float uImgAspect;
  uniform float uTileAspect;
  uniform float uZoom;
  uniform float uLumParallax;
  uniform float uParallax;
  uniform float uTileW;
  uniform float uBlur;
  uniform float uHover;
  uniform float uDim;
  uniform float uDimBrightness;
  uniform float uDimBlur;
  varying vec2 vUv;

  const vec3 LUMA = vec3(0.299, 0.587, 0.114);

  vec2 fitScale() {
    return uImgAspect > uTileAspect
      ? vec2(uTileAspect / uImgAspect, 1.0)
      : vec2(1.0, uImgAspect / uTileAspect);
  }

  void main() {
    float dim = uDim * (1.0 - uHover);
    vec2 fit = fitScale();
    float px = vUv.x * (uTileW + uBlur) - uBlur * 0.5;
    float drift = uParallax * 0.5 * (1.0 - fit.x / uZoom);

    vec2 probe = (vec2(clamp(px / uTileW, 0.0, 1.0), vUv.y) - 0.5) * fit / uZoom + 0.5;
    probe.x += drift;
    float light = dot(texture2D(uTex, probe, 5.0).rgb, LUMA);
    float lightDrift = uParallax * uLumParallax * (light - 0.5);

    int taps = uBlur > 1.5 ? 8 : 1;
    vec3 total = vec3(0.0);
    float hits = 0.0;
    for (int i = 0; i < 8; i++) {
      if (i >= taps) break;
      float spread = taps == 1 ? 0.0 : float(i) / 7.0 - 0.5;
      float sx = (px + spread * uBlur) / uTileW;
      if (sx < 0.0 || sx > 1.0) continue;
      vec2 uv = (vec2(sx, vUv.y) - 0.5) * fit / uZoom + 0.5;
      uv.x += drift + lightDrift;
      total += texture2D(uTex, clamp(uv, 0.0, 1.0), dim * uDimBlur).rgb;
      hits += 1.0;
    }
    if (hits == 0.0) discard;

    vec3 color = total / hits;
    float grey = dot(color, LUMA);
    vec3 shaded = mix(vec3(grey), color, 0.87 + 0.13 * uHover) * mix(1.0, uDimBrightness, dim);
    gl_FragColor = vec4(shaded, hits / float(taps));
  }
`;

class Stage {
  width = 0;
  height = 0;
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  camera: PerspectiveCamera;

  constructor(private host: HTMLElement) {
    this.measure();
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setClearColor(0xe3e0e0, 0);
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(this.renderer.domElement);
    this.camera = this.createCamera();
  }

  measure() {
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
  }

  createCamera() {
    const camera = new PerspectiveCamera(FOV, this.width / this.height, 0.1, 10000);
    camera.position.set(0, 0, this.height / 2 / Math.tan(MathUtils.degToRad(FOV / 2)));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    return camera;
  }

  resize() {
    this.measure();
    this.renderer.setSize(this.width, this.height);
    this.camera = this.createCamera();
  }
}

interface Tile {
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  link: HTMLAnchorElement;
  width: number;
  position: number;
  index: number;
}

export function startHomeStrip(options: IntroOptions = {}) {
  const host = document.getElementById('webgl');
  if (!host) return null;
  const editing = import.meta.env.DEV && options.editing;
  const slides: Slide[] = JSON.parse(host.dataset.works!);
  const rail = host.querySelector<HTMLElement>('.p-home-mv__tiles')!;
  const access = host.querySelector<HTMLElement>('.home-prints')!;
  const root = host.closest<HTMLElement>('.p-home-mv')!;
  const reel = root.querySelector<HTMLElement>('.home-reel')!;
  const entries = Array.from(reel.querySelectorAll<HTMLElement>(':scope > *'));
  const caption = root.querySelector<HTMLElement>('.p-home-mv__list')!;
  const credits = caption.querySelectorAll<HTMLElement>(':scope > *');
  const alternates = root.querySelectorAll<HTMLElement>('.home-alternates > div');
  const numbers = root.querySelectorAll<HTMLElement>('[data-home-number]');
  const loader = new TextureLoader();
  const inputs = new AbortController();
  const { signal } = inputs;
  const count = slides.length;
  const wrap = (i: number) => ((i % count) + count) % count;
  const covers = Array.from(access.querySelectorAll('img'));
  const previews = Array.from(reel.querySelectorAll('img'));
  const pending = new Set(covers.filter(img => img.hasAttribute('src') && !img.complete));
  let showing = false;
  let selected = -1;
  function requestCover(index: number, priority: 'high' | 'auto' | 'low') {
    const cover = covers[index];
    if (!cover.dataset.src) {
      if (pending.has(cover) && priority === 'high') cover.fetchPriority = 'high';
      return;
    }
    pending.add(cover);
    for (const img of [cover, previews[index]]) {
      img.fetchPriority = priority;
      if (img.dataset.srcset) img.srcset = img.dataset.srcset;
      img.src = img.dataset.src!;
      delete img.dataset.srcset;
      delete img.dataset.src;
    }
  }
  function loadNearby() {
    for (let distance = 2; distance <= count / 2 && pending.size < 2; distance++) {
      requestCover(wrap(selected + distance), 'low');
      if (pending.size < 2) requestCover(wrap(selected - distance), 'low');
    }
  }
  for (const cover of covers) {
    const done = () => {
      pending.delete(cover);
      loadNearby();
    };
    cover.addEventListener('load', done, {signal});
    cover.addEventListener('error', done, {signal});
  }
  function describe(index: number) {
    if (selected === index) return;
    if (selected !== -1) {
      numbers[selected].hidden = true;
      credits[selected].hidden = true;
      if (editing) alternates[selected].hidden = true;
    }
    selected = index;
    requestCover(index, 'high');
    requestCover(wrap(index + 1), 'auto');
    requestCover(wrap(index - 1), 'auto');
    const hasFocus = !editing && reel.contains(document.activeElement);
    entries.forEach((entry,i) => {
      const offset = wrap(i-index+Math.floor(count/2))-Math.floor(count/2);
      entry.style.setProperty('--offset',String(offset));
      if (Math.abs(offset)<=2) entry.dataset.distance=String(Math.abs(offset));
      else delete entry.dataset.distance;
      if (editing) entry.inert = Math.abs(offset)>2;
      else entry.tabIndex = i===index ? 0 : -1;
      entry.setAttribute('aria-current',String(i===index));
    });
    if (hasFocus) entries[index].focus({preventScroll:true});
    numbers[index].hidden = false;
    const name = credits[index];
    name.hidden = false;
    if (editing) alternates[index].hidden = false;
    else if (!reduce) name.animate([{ opacity: 0, transform: 'translateY(11px)' }, { opacity: 1, transform: 'none' }], {duration: 340, easing: 'ease-out'});
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const controls = root.querySelectorAll<HTMLButtonElement>('[data-home-step]');
  const typing = (event:Event) => editing && event.target instanceof Element &&
    !!event.target.closest('[contenteditable], input, select, textarea, #edit-tools');
  const moveBy = (step: number) => go(wrap(selected + step));
  const scrollToCover = (index: number) => {
    access.children[index].scrollIntoView({block: 'nearest', inline: 'center', behavior: 'instant'});
  };
  let selectNative = describe;
  let go = (index: number) => {
    scrollToCover(index);
    selectNative(index);
  };
  access.addEventListener('scroll', () => {
    if (showing) return;
    const region = access.getBoundingClientRect();
    const centers = [...access.children].map(el => {
      const r = el.getBoundingClientRect();
      return Math.abs(r.left + r.width / 2 - region.left - region.width / 2);
    });
    selectNative(centers.indexOf(Math.min(...centers)));
  }, {signal});
  controls.forEach(button => button.addEventListener('click', () => moveBy(Number(button.dataset.homeStep)), {signal}));
  window.addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing || typing(e) || root.closest('[inert]')) return;
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      moveBy(e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1);
    }
  }, {signal});
  let lastTurn=-Infinity, lastWheel=0, wheelSum=0;
  function turn(e:WheelEvent) {
    if (e.ctrlKey || typing(e) || root.closest('[inert]')) return;
    e.preventDefault();
    e.stopPropagation();
    const delta=e.deltaY || e.deltaX;
    const now=performance.now();
    if(now-lastTurn<240) return;
    if(now-lastWheel>220 || delta*wheelSum<0) wheelSum=0;
    lastWheel=now;
    wheelSum+=delta*(e.deltaMode===1?20:e.deltaMode===2?innerHeight:1);
    if(Math.abs(wheelSum)<16) return;
    moveBy(Math.sign(wheelSum));
    lastTurn=now;
    wheelSum=0;
  }
  reel.addEventListener('wheel',turn,{signal,passive:false});
  let reelDrag:{id:number;y:number;index:number}|null=null;
  let dragged=false;
  reel.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0) return;
    dragged=false;
    if (typing(e)) return;
    reelDrag={id:e.pointerId,y:e.clientY,index:selected};
    (e.target as Element).setPointerCapture(e.pointerId);
  },{signal});
  reel.addEventListener('pointermove',e=>{
    if (e.pointerId!==reelDrag?.id) return;
    const dy=reelDrag.y-e.clientY;
    if(Math.abs(dy)>7) dragged=true;
    const next=wrap(reelDrag.index+Math.round(dy / entries[0].offsetHeight));
    if(next!==selected) go(next);
  },{signal});
  const releaseReel = (event: PointerEvent) => {
    if (event.pointerId === reelDrag?.id) reelDrag = null;
  };
  reel.addEventListener('pointerup',releaseReel,{signal});
  reel.addEventListener('pointercancel',releaseReel,{signal});
  reel.addEventListener('lostpointercapture',releaseReel,{signal});
  const cancelDragClick = (area:HTMLElement, moved:()=>boolean) => {
    window.addEventListener('click',e=>{
      if (e.detail && moved() && area.contains(e.target as Node)) {e.preventDefault();e.stopPropagation();}
    },{capture:true,signal});
  };
  cancelDragClick(reel,()=>dragged);
  if (editing) {
    entries.forEach((entry,i)=>entry.addEventListener('click',e=>{
      if (!(e.target as Element).closest('[data-edit],img')) go(i);
    },{signal}));
  }
  const initial = wrap(options.initialSlide ?? 0);
  describe(0);
  if (initial) go(initial);
  loadNearby();
  const accessibleStrip = () => {
    root.setAttribute('data-still', '');
    if (editing) host.addEventListener('wheel',turn,{signal,passive:false});
    else window.addEventListener('wheel',turn,{signal,passive:false});
    go(initial);
    return () => inputs.abort();
  };
  if (reduce) return accessibleStrip();
  let stage: Stage;
  try {
    stage = new Stage(host);
  } catch {
    return accessibleStrip();
  }
  const aspects = covers.map(img => Number(img.getAttribute('width')) / Number(img.getAttribute('height')));
  const textures: (Texture | undefined)[] = [];
  const failed = new Set<number>();
  const geometry = new PlaneGeometry(1, 1, 32, 1);
  const shared = {
    uBend: { value: 0 }, uBaseBend: { value: .34 }, uDepth: { value: 79 },
    uAreaWorld: { value: new Vector2() }, uBlur: { value: 1 }, uLumParallax: { value: .008 },
    uDim: { value: 0 }, uDimBrightness: { value: .58 }, uDimBlur: { value: 1.6 },
  };
  const tiles: Tile[] = [];
  let period = 0, offset = 0, speed = 0, target: number | null = null;
  let hovered = -1, pointer: number | null = null, startX = 0, startY = 0, lastX = 0;
  let moved = false, previous = performance.now(), idleUntil = options.initialSlide == null ? 0 : previous+2800;
  const motion = { intro: editing ? 0 : options.revisit ? .32 : 1 };
  const galleryTextures = new Map<PictureKey, Texture>();
  const loadingGallery = new Set<PictureKey>();
  let currentFrame: PictureKey | undefined;
  let slideTimer = 0;
  function textureFor(i:number, texture:Texture | undefined) {
    for (const tile of tiles) if(tile.index === i) {
      tile.mesh.visible = !!texture;
      if (!texture) continue;
      const uniforms = tile.mesh.material.uniforms;
      uniforms.uTex.value = texture;
      uniforms.uImgAspect.value = textureAspect(texture);
    }
  }
  function hover(i: number) {
    if (i === hovered) return;
    clearInterval(slideTimer);
    currentFrame = undefined;
    if (hovered >= 0) textureFor(hovered, textures[hovered]);
    hovered = i;
    if (i < 0 || !slides[i].gallery.length) return;
    const keys = slides[i].gallery;
    let frame = 0;
    slideTimer = window.setInterval(() => {
      const key = keys[frame++ % (keys.length + 1)];
      currentFrame = key;
      if (!key) return textureFor(i, textures[i]);
      const ready = galleryTextures.get(key);
      if (ready) return textureFor(i, ready);
      if (loadingGallery.has(key)) return;
      loadingGallery.add(key);
      loader.load(pictureSrc(key), tex => {
        loadingGallery.delete(key);
        if(signal.aborted) return tex.dispose();
        galleryTextures.set(key, tex);
        if (hovered === i && currentFrame === key) textureFor(i, tex);
      }, undefined, () => loadingGallery.delete(key));
    }, 900);
  }
  function clearFrames() {
    for (const tile of tiles) {
      tile.mesh.material.dispose();
      stage.scene.remove(tile.mesh);
      tile.link.remove();
    }
    tiles.length = 0;
  }
  function layout() {
    hover(-1);
    pointer = null;
    speed = 0;
    clearFrames();
    stage.resize();
    const {width, height} = stage;
    const gap = Math.max(12, Math.min(28, width * .015));
    shared.uAreaWorld.value.set(0, width * .62);
    const widths = aspects.map(aspect => height * aspect);
    const unit = widths.reduce((sum, w) => sum + w + gap, 0);
    const runs = Math.max(1, Math.ceil((2 * width + Math.max(...widths) * 2) / unit));
    period = runs * unit;
    let x = -widths[0] / 2;
    for (let j = 0; j < count * runs; j++) {
      const index = j % count;
      const w = widths[index];
      const aspect = w / height;
      const material = new ShaderMaterial({
        transparent: true, vertexShader, fragmentShader,
        uniforms: { ...shared, uTex: { value: textures[index] }, uImgAspect: { value: aspect },
          uTileAspect: { value: aspect }, uTileW: { value: w }, uParallax: { value: 0 },
          uHover: { value: 0 }, uZoom: { value: 1.025 } },
      });
      const mesh = new Mesh(geometry, material);
      mesh.visible = !!textures[index];
      stage.scene.add(mesh);
      const link = document.createElement('a');
      if (editing) link.dataset.editPicture = String(pictureNumber(slides[index].image));
      else link.href = slides[index].href;
      link.tabIndex = -1;
      link.draggable = false;
      link.dataset.frame = String(index);
      link.setAttribute('aria-label', slides[index].title);
      if (!editing) {
        link.addEventListener('pointerenter', e => { if(e.pointerType === 'mouse' && pointer === null && Math.abs(speed) < 90 && target === null) hover(index); });
        link.addEventListener('pointerleave', () => { if (hovered === index) hover(-1); });
      }
      rail.append(link);
      tiles.push({ mesh, link, position: x + w / 2, index, width: w });
      x += w + gap;
    }
    offset = tiles[selected].position;
    target = null;
  }
  covers.forEach((cover, index) => {
    const update = async () => {
      const src = cover.currentSrc;
      let texture: Texture;
      try {
        texture = await textureFromPicture(cover);
      } catch {
        if (!signal.aborted && cover.currentSrc === src) failed.add(index);
        return;
      }
      if (signal.aborted || cover.currentSrc !== src) {
        texture.dispose();
        return;
      }
      failed.delete(index);
      textures[index]?.dispose();
      textures[index] = texture;
      const aspect = textureAspect(texture);
      if (!cover.srcset && aspects[index] !== aspect) {
        aspects[index] = aspect;
        if (tiles.length) layout();
      } else {
        textureFor(index, texture);
      }
    };
    cover.addEventListener('load', update, {signal});
    cover.addEventListener('error', () => failed.add(index), {signal});
    if (cover.complete && cover.hasAttribute('src')) {
      if (cover.naturalWidth) update();
      else failed.add(index);
    }
  });
  layout();
  const round = (v:number) => v - Math.round(v / period) * period;
  selectNative = index => {
    offset = tiles[index].position;
    speed = 0;
    target = null;
    describe(index);
  };
  go = index => {
    if (!showing) {
      scrollToCover(index);
      selectNative(index);
      return;
    }
    hover(-1);
    const candidates = tiles.filter(t=>t.index===index).map(t=>round(t.position-offset));
    target = offset + candidates.reduce((a,b) => Math.abs(a) <= Math.abs(b) ? a : b);
    speed = 0;
    idleUntil = performance.now() + 2800;
    describe(index);
  };
  access.addEventListener('focusin', e => {
    go([...access.children].indexOf(e.target as Element));
  }, {signal});
  rail.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary) return;
    pointer = e.pointerId;
    startX = lastX = e.clientX;
    startY = e.clientY;
    target = null;
    speed = 0;
    moved = false;
    (e.target as Element).setPointerCapture(e.pointerId);
  }, {signal});
  rail.addEventListener('pointermove', e => {
    if (pointer !== e.pointerId) return;
    if (Math.hypot(e.clientX-startX,e.clientY-startY) > 7) moved = true;
    if (!moved) return;
    hover(-1);
    const dx = e.clientX-lastX;
    offset -= dx;
    speed = MathUtils.clamp(-dx * 35, -1900, 1900);
    lastX = e.clientX;
  }, {signal});
  const release = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return;
    if (event.type !== 'pointerup') speed = 0;
    pointer = null;
    idleUntil = performance.now() + 900;
  };
  rail.addEventListener('pointerup', release, {signal});
  rail.addEventListener('pointercancel', release, {signal});
  rail.addEventListener('lostpointercapture', release, {signal});
  cancelDragClick(rail,()=>moved);
  const wheel = (e:WheelEvent) => {
    if (e.ctrlKey || root.closest('[inert]')) return;
    if (editing) e.preventDefault();
    hover(-1);
    target = null;
    speed = MathUtils.clamp(speed + (e.deltaX + e.deltaY) * (e.deltaMode === 1 ? 62 : 4.3), -2400, 2400);
  };
  if (editing) host.addEventListener('wheel',wheel,{passive:false,signal});
  else window.addEventListener('wheel',wheel,{passive:true,signal});
  const resize = new ResizeObserver(() => {
    if (host.clientWidth !== stage.width || host.clientHeight !== stage.height) layout();
  });
  resize.observe(host);
  const project = (x: number) => {
    const side = MathUtils.clamp(x / shared.uAreaWorld.value.y,-1,1);
    const bend = shared.uBend.value;
    const z = shared.uDepth.value * (-(shared.uBaseBend.value + Math.abs(bend)) * side * side + bend * side * .5);
    return stage.camera.position.z / (stage.camera.position.z - z);
  };
  const shouldRender = createFrameLimiter();
  let request = 0;
  function draw(now:number) {
    request = requestAnimationFrame(draw);
    if (!shouldRender(now)) return;
    const dt = Math.min(.06,(now-previous)/1000);
    previous = now;
    if (!showing && !textures[selected]) {
      if (!failed.has(selected)) return;
      const next = textures.findIndex(Boolean);
      if (next < 0) return;
      selectNative(next);
    }
    if (target !== null) {
      offset = MathUtils.damp(offset,target,10,dt);
      if (Math.abs(target-offset) < .45) { offset = target; target = null; }
    } else if (pointer === null) {
      const glide = showing && !editing && hovered < 0 && !reelDrag && now > idleUntil && !caption.matches(':hover')
        && !access.matches(':focus-within') && !reel.matches(':hover,:focus-within');
      offset = round(offset + (speed + (glide ? 36 : 0)) * dt);
      speed *= Math.exp(-3.2 * dt);
    }
    shared.uBend.value = MathUtils.damp(shared.uBend.value, MathUtils.clamp(speed / 4400, -.5,.5),7,dt);
    shared.uBlur.value = MathUtils.damp(shared.uBlur.value, Math.max(1,Math.abs(speed)*.014),10,dt);
    shared.uDim.value = MathUtils.damp(shared.uDim.value,hovered>=0?1:0,8,dt);
    let closest = Infinity, nearest = 0;
    for (const tile of tiles) {
      const {mesh,link,index,width} = tile;
      const center = round(tile.position-offset);
      const x = center + motion.intro * MathUtils.clamp(center, -stage.width, stage.width) * .62;
      if(Math.abs(center)<closest) { closest = Math.abs(center); nearest = index; }
      mesh.position.x = x;
      mesh.scale.set(width + shared.uBlur.value,stage.height,1);
      const uniforms = mesh.material.uniforms;
      uniforms.uHover.value = MathUtils.damp(uniforms.uHover.value, hovered===index?1:0, 9, dt);
      uniforms.uParallax.value = MathUtils.clamp(x / shared.uAreaWorld.value.y,-1,1);
      const l = x-width/2, r=x+width/2;
      const left = l*project(l), right = r*project(r);
      const span = Math.max(0,right-left);
      if (editing) link.style.width = span+'px';
      link.style.transform = `translate3d(${left + stage.width/2}px,-50%,0) scale(${editing?1:span},${project(x)})`;
    }
    if(target === null) describe(hovered < 0 ? nearest : hovered);
    stage.renderer.render(stage.scene,stage.camera);
    if (!showing) {
      host.setAttribute('data-webgl', 'on');
      showing = true;
      if (editing) access.inert = true;
      else gsap.to(motion,{intro:0,duration:options.revisit ? .9 : 1.65,ease:'power3.out'});
    }
  }
  draw(previous);
  return () => {
    inputs.abort();
    resize.disconnect();
    cancelAnimationFrame(request);
    clearInterval(slideTimer);
    gsap.killTweensOf(motion);
    clearFrames();
    geometry.dispose();
    textures.forEach(t=>t?.dispose());
    galleryTextures.forEach(t=>t.dispose());
    stage.renderer.dispose();
    stage.renderer.forceContextLoss();
    stage.renderer.domElement.remove();
  };
}
