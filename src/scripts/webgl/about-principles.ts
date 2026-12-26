import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  Color,
  DynamicDrawUsage,
  MathUtils,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';
import { torii } from './dots/torii';
import { fan, broom } from './dots/wind';
import { mansion } from './dots/mansion';
import { newspaper, headline, masthead } from './dots/newspaper';
import type { Grain } from './dots/grain';
import { matchDots, sampleDots } from '../dot-shapes';
import { afterCanvasFonts, canvasSans } from '../canvas-fonts';
import { createFrameLimiter } from './frame-limiter';

interface Identity {text: string; style?: string}
function readIdentities(column: HTMLElement) {
  const values: Identity[] = JSON.parse(column.dataset.identities!);
  const sample = document.createElement('span');
  sample.hidden = true;
  column.append(sample);
  const names = values.map(({text,style}) => {
    sample.style.cssText = style ?? '';
    const format = getComputedStyle(sample);
    const scale = parseFloat(sample.style.fontSize || '100') / 100;
    const family = sample.style.fontFamily ? format.fontFamily : canvasSans(text);
    const weight = sample.style.fontWeight || '700';
    const tint = sample.style.color ? new Color(format.color).convertLinearToSRGB() : new Color(.76,.76,.76);
    return {text, scale, family, weight, tint};
  });
  sample.remove();
  return names;
}
type Identities = ReturnType<typeof readIdentities>;
const studies = [
  ['博丽神社的鸟居 · 风起', '博丽神社的鸟居 · 风息'],
  ['天狗的团扇', '魔理沙的扫帚'],
  ['爱丽丝的洋馆 · 点灯', '爱丽丝的洋馆 · 熄灯'],
  [`${masthead.text} · 报纸`, masthead.text],
];
const signatureIndex = studies.length;
const columns = 120, rows = 60;

const vertexShader = `
  uniform float uTime, uScale, uTurn, uPosition, uTravel;
  uniform int uMode;
  uniform vec3 uPointer, uTap;
  attribute vec3 destination;
  attribute vec4 tones;
  varying float vInk, vDiameter;

  mat2 spin(float angle) {
    float c = cos(angle), s = sin(angle);
    return mat2(c, s, -s, c);
  }

  void main() {
    float grain = fract(float(gl_VertexID)*.618034);
    float seed = fract(float(gl_VertexID)*.75487766);
    float t = uTime;
    vec2 xy;
    float ink, size;
    if (uMode == ${signatureIndex}) {
      vec2 uv = (position.xy + .5) / vec2(${columns}., ${rows}.);
      xy = (uv - .5) * vec2(2., -2.);
      ink = position.z * (.55 + .08 * sin(uv.x * 4. + t * .42));
      size = 2.63;
    } else {
      float age = clamp(uTap.z / 1.7, 0., 1.);
      float pulse = sin(3.14159*age) * (1. - age);
      float turn = uTurn + .11*uPosition + uPointer.x*uPointer.z*.15;
      vec3 p = position;
      ink = tones.x;
      float sway = tones.w;
      float headline = 0.;
      if (uMode == 0) {
        float gust = sin(7.*p.x - 2.6*t);
        float angle = mix(-.12,.27,smoothstep(.05,.85,uTravel));
        p.x += sway*(.027*gust + .21*pulse);
        p.z += sway*(.043*cos(6.*p.x-t*2.) + .1*pulse);
        p.y += sway*(.015*gust+.036*pulse);
        p.xz = spin(angle+.042*sin(.43*t)+turn) * p.xz;
        p *= 1. + .08*pulse;
      } else if (uMode == 2) {
        float lit = smoothstep(.04,.31,uTravel - .49*(p.x+.79) + .12*p.y);
        ink += lit * tones.z * (.78 + .08*sin(p.x*13.+t));
        ink *= 1.-.18*uTravel*(1.-tones.z);
        p.xz = spin(mix(.28,-.29,smoothstep(0.,1.,uTravel))+.04*sin(.32*t)+turn)*p.xz;
        p.yz = spin(-.075+.047*uPosition) * p.yz;
      } else {
        bool paper = uMode == 3;
        float delay = .16*seed + .105*(1.+position.x);
        float f = smoothstep(delay, .80+.18*grain, uTravel);
        float arc = 4.*f*(1.-f);
        float phase = 6.2831853*seed + 3.*position.y + 1.6*f;
        p = mix(position, destination, f);
        ink = mix(tones.x, tones.y, f);
        if (paper) {
          headline = f;
          p.z += (1.-f)*.037*sin(4.*p.x-2.*p.y+t);
          p.xy = spin((1.-f)*(.036*sin(.64*t)+.12*turn)) * p.xy;
          p.y += (1.-f)*.022*cos(t*.76);
          p.xz = spin((1.-f)*(.115*sin(.59*t)+turn)) * p.xz;
          p.yz = spin((1.-f)*.125)*p.yz;
          p.xy += vec2(.15*cos(phase), (.18+.19*grain)*sin(phase)+.185*position.y)*arc;
        } else {
          sway = mix(tones.w,tones.z,f);
          p.xy = spin((1.-f)*.09*sin(1.4*t)+.075*sin(.8*t)+turn*.24)*p.xy;
          p.y += .028*sin(1.28*t+p.x)+sway*.019*cos(3.*t+4.*p.x);
          p.z += sway*.054*sin(1.5*t+4.*p.x);
          p.xz = spin(turn+.135*cos(t*.78)) * p.xz;
          p.xy += vec2(-p.y*.34+.17*cos(phase),p.x*.37+.19*sin(phase))*arc;
        }
        p.z += (.22*cos(phase)+.19*(grain-.5))*arc;
        ink += .17*arc;
      }
      xy = p.xy / (1.-p.z*.16);
      vec2 impact = xy-uTap.xy;
      float ring = length(impact)-uTap.z*1.05;
      float ripple = exp(-ring*ring*50.)*(1.-age);
      xy += impact*ripple*.078;
      ink *= (.92 + .29*p.z + .36*ripple) * (1.+.26*headline);
      size = (1.98 + .52*ink + .24*p.z) * (1.-.26*headline);
    }

    vec2 diff = xy-uPointer.xy;
    float gain = exp(-dot(diff,diff)*24.)*uPointer.z;
    if (uMode < 3) xy += diff*gain*.27;
    vInk = clamp(ink*(.87+.23*grain)*(1.+gain*.28),0.,.97);
    vDiameter = max(1.,size*uScale);
    gl_PointSize = vDiameter + 1.;
    gl_Position = vec4(xy,0.,1.);
  }
`;

const fragmentShader = `
  uniform vec3 uTint;
  varying float vInk, vDiameter;
  void main() {
    float edge = length(gl_PointCoord - .5) * (vDiameter + 1.) - vDiameter * .5;
    float coverage = 1. - smoothstep(-.5, .5, edge);
    gl_FragColor = vec4(uTint, vInk * coverage);
  }
`;

function model(first:Grain[], second?:Grain[]) {
  const geometry = new BufferGeometry();
  const size = Math.max(first.length,second?.length ?? 0);
  const origin = new BufferAttribute(new Float32Array(size*3),3);
  const target = second ? new BufferAttribute(new Float32Array(size*3),3) : origin;
  const tones = new BufferAttribute(new Float32Array(size*4),4);
  if (second) {
    const project = ({x,y,z,ink,sway}:Grain) => ({x,y,z:ink,depth:z,sway});
    const [a,b] = matchDots([first.map(project),second.map(project)],2,2);
    for (let i=0; i<size; i++) {
      origin.setXYZ(i,a[i].x,a[i].y,a[i].depth!);
      target.setXYZ(i,b[i].x,b[i].y,b[i].depth!);
      tones.setXYZW(i,a[i].z,b[i].z,b[i].sway ?? 0,a[i].sway ?? 0);
    }
  } else {
    first.forEach(({x,y,z,ink,glow,sway},i)=>{
      origin.setXYZ(i,x,y,z);
      tones.setXYZW(i,ink,ink,glow ?? 0,sway ?? 0);
    });
  }
  geometry.setAttribute('position',origin);
  geometry.setAttribute('destination',target);
  geometry.setAttribute('tones',tones);
  return geometry;
}

function letterforms(names: Identities) {
  const scale = 4;
  const sheet = document.createElement('canvas');
  sheet.width = columns * scale;
  sheet.height = rows * scale;
  const ctx = sheet.getContext('2d', { willReadFrequently: true })!;
  ctx.textAlign = 'center';
  const shapes = names.map(({ text, scale: typeScale, family, weight }) => {
    ctx.clearRect(0, 0, sheet.width, sheet.height);
    const maxWidth = sheet.width * .9;
    ctx.font = `${weight} ${40 * scale}px ${family}`;
    const width = ctx.measureText(text).width;
    const size = Math.min(52, 40 * typeScale * (width > maxWidth ? maxWidth / width : 1));
    ctx.font = `${weight} ${size * scale}px ${family}`;
    const bounds = ctx.measureText(text);
    const y = (sheet.height + bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2;
    ctx.fillText(text, sheet.width / 2, y, maxWidth);
    return sampleDots(ctx, scale);
  });
  return matchDots(shapes, columns, rows);
}

function signatureDots(names: Identities) {
  const shapes = letterforms(names);
  const geometry = new BufferGeometry();
  const coords = new Float32Array(shapes[0].length * 3);
  const position = new BufferAttribute(coords, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  const paths = shapes[0].map((dot, i) => {
    position.setXYZ(i, dot.x, dot.y, dot.z);
    return { start: new Vector3(), bendX: 0, bendY: 0, delay: 0,
      duration: .86 + Math.random() * .23, seed: Math.random() };
  });
  let cycle = 0, moving = false;
  function update(next: number, elapsed: number) {
    if (next !== cycle) {
      cycle = next;
      moving = true;
      paths.forEach((path, i) => {
        const { x, y } = path.start.fromArray(coords, i * 3);
        const sweep = x / columns;
        const phase = sweep * 8 + cycle * 1.7 + y * .095;
        path.delay = .29 * (cycle % 2 ? sweep : 1 - sweep) + .14 * path.seed;
        path.bendX = 4 * Math.sin(phase) + 5 * (path.seed - .5);
        path.bendY = (y - rows / 2) * .45 + 6 * Math.cos(phase) + 9 * (path.seed - .5);
      });
    }
    if (!moving) return;
    moving = false;
    const target = shapes[cycle % shapes.length];
    for (let i = 0; i < paths.length; i++) {
      const { start, bendX, bendY, delay, duration } = paths[i];
      const end = target[i];
      const t = MathUtils.smoothstep(elapsed, delay, delay + duration);
      if (t < 1) moving = true;
      const arc = 4 * t * (1 - t);
      position.setXYZ(i,
        MathUtils.lerp(start.x, end.x, t) + bendX * arc,
        MathUtils.lerp(start.y, end.y, t) + bendY * arc,
        MathUtils.lerp(start.z, end.z, t) + .12 * arc);
    }
    position.needsUpdate = true;
  }
  return { geometry, update };
}

function attachArtwork(section: HTMLElement, index: number, signal: AbortSignal, repaint: () => void, names: Identities) {
  const button = document.createElement('button');
  const signature = index === signatureIndex;
  button.className = 'principle-art';
  button.type = 'button';
  button.setAttribute('aria-label', signature ? names[0].text : studies[index][0]);
  if (!signature) button.setAttribute('aria-pressed','false');
  section.append(button);

  const state = {
    button, index, pointer: new Vector3(), focus: new Vector3(),
    tap: new Vector3(0, 0, 2), cycle: 0, turn: 0, targetTurn: 0,
    elapsed: 0, travel: 0, startTravel: 0, startedAt: -2000,
    advance() {
      state.tap.z = 0;
      state.elapsed = 0;
      state.startTravel = state.travel;
      state.startedAt = performance.now();
      state.cycle++;
      if (signature) button.setAttribute('aria-label', names[state.cycle % names.length].text);
      else {
        button.setAttribute('aria-label',studies[index][state.cycle % 2]);
        button.setAttribute('aria-pressed',String(!!(state.cycle % 2)));
      }
    },
  };
  let drag: { x: number; angle: number } | undefined;
  let dragged = false;
  const local = (e: MouseEvent) => {
    const b = button.getBoundingClientRect();
    return new Vector3((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2, 1);
  };
  button.addEventListener('pointerdown', event => {
    if (event.button || !event.isPrimary) return;
    button.setPointerCapture(event.pointerId);
    if (!signature && !(index === 3 && state.cycle % 2)) drag = { x: event.clientX, angle: state.targetTurn };
    dragged = false;
    state.focus.copy(local(event));
    repaint();
  }, { signal });
  button.addEventListener('pointermove', event => {
    if (!event.isPrimary) return;
    state.focus.copy(local(event));
    if (drag) {
      const dx = event.clientX - drag.x;
      if (Math.abs(dx) > 7) dragged = true;
      state.targetTurn = MathUtils.clamp(drag.angle + dx / button.clientWidth * 2.4, -.87, .87);
    }
    repaint();
  }, { signal });
  const leave = () => {
    drag = undefined;
    state.targetTurn = 0;
    state.focus.set(0, 0, 0);
    repaint();
  };
  button.addEventListener('pointerleave', leave, { signal });
  button.addEventListener('pointercancel', leave, { signal });
  button.addEventListener('pointerup', event => {
    drag = undefined;
    state.targetTurn = 0;
    if (event.pointerType !== 'mouse') leave();
  }, { signal });
  button.addEventListener('click', event => {
    if (event.detail && dragged) return;
    if (event.detail) state.tap.copy(local(event));
    else state.tap.set(0, 0, 0);
    state.advance();
    repaint();
  }, { signal });
  return state;
}

export function startAboutPrinciples() {
  const scroller = document.getElementById('swup')!;
  const column = scroller.querySelector<HTMLElement>('.p-about-philosophy__principles');
  const layer = scroller.querySelector<HTMLElement>('.p-about-philosophy__webgl');
  if (!column || !layer) return null;

  const surface = document.createElement('canvas');
  const context = surface.getContext('webgl2', { alpha: true, depth: false, antialias: false });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas: surface, context, alpha: true });
  renderer.autoClear = false;
  renderer.setClearColor(0, 0);
  layer.append(surface);
  for (const element of [layer, column]) element.setAttribute('data-sculptures', '');

  const controls = new AbortController();
  const { signal } = controls;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const camera = new Camera();
  const scene = new Scene();
  const sheets = newspaper();
  const models = [model(torii()),model(fan(),broom()),model(mansion()),model(sheets,headline())];
  const names = readIdentities(column);
  let signature = signatureDots(names);
  const uniforms = {
    uTint: {value: new Color(.76,.76,.76)},
    uMode: { value: 0 }, uTime: { value: 0 }, uScale: { value: 1 },
    uPosition: { value: 0 }, uTurn: { value: 0 }, uTravel: { value: 0 },
    uPointer: { value: new Vector3() }, uTap: { value: new Vector3() },
  };
  const material = new ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    depthWrite: false, depthTest: false, transparent: true,
  });
  Object.assign(material.defaultAttributeValues, {destination:[0,0,0], tones:[0,0,0,0]});
  const points = new Points(models[0], material);
  points.frustumCulled = false;
  scene.add(points);

  let request = 0, last = performance.now();
  const visible = new Set<Element>();
  function schedule() {
    if (!request && visible.size && !document.hidden) request = requestAnimationFrame(draw);
  }
  const works = [...column.querySelectorAll<HTMLElement>('.p-about-philosophy__principle, .about-colophon')]
    .map((section, index) => attachArtwork(section, index, signal, schedule, names));
  function loadLetterforms() {
    const current = signature;
    afterCanvasFonts(names, signal, () => {
      if (current !== signature) return;
      signature.geometry.dispose();
      signature = signatureDots(names);
      signature.update(works[signatureIndex].cycle, 2);
      schedule();
    });
  }
  loadLetterforms();
  afterCanvasFonts([masthead], signal, () => {
    models[3].dispose();
    models[3] = model(sheets,headline());
    schedule();
  });
  const labels = Array.from(column.querySelectorAll<HTMLElement>('.about-identities [data-edit]'));
  if (labels.length) {
    const item=works[signatureIndex];
    const preview=(index:number)=>{
      item.cycle=index;
      item.startedAt=-2000;
      item.button.setAttribute('aria-label',names[index].text);
      schedule();
    };
    labels.forEach((label,i)=>label.addEventListener('focus',()=>preview(i),{signal}));
    column.addEventListener('identity-change', event=>{
      column.dataset.identities=JSON.stringify(labels.map(label=>({text:label.textContent,style:label.style.cssText})));
      names.splice(0,names.length,...readIdentities(column));
      signature.geometry.dispose();
      signature=signatureDots(names);
      loadLetterforms();
      preview(labels.indexOf(event.target as HTMLElement));
    },{signal});
    item.button.addEventListener('click',()=>{
      const index=(item.cycle+names.length-1)%names.length;
      labels[index].focus({preventScroll:true});
    },{signal});
  }
  const shouldRender = createFrameLimiter();
  function draw(now: number) {
    request = 0;
    if (!shouldRender(now)) {
      schedule();
      return;
    }
    const still = motion.matches;
    const dt = Math.min(.06, (now - last) / 1000);
    last = now;
    if (!still) uniforms.uTime.value += dt;
    renderer.clear();
    const bounds = surface.getBoundingClientRect();
    for (const item of works) {
      if (!visible.has(item.button)) continue;
      const rect = item.button.getBoundingClientRect();
      const width = rect.width;
      renderer.setViewport(rect.left - bounds.left, bounds.bottom - rect.bottom, width, rect.height);
      if (item.index === signatureIndex && !still && !labels.some(label=>label.hasAttribute('data-selected'))) {
        item.elapsed += dt;
        if (item.elapsed >= 4.8) item.advance();
      }
      item.tap.z = still ? 2 : Math.max(0,now-item.startedAt)/1000;
      if (item.index === signatureIndex) {
        signature.update(item.cycle, item.tap.z);
        uniforms.uTint.value.copy(names[item.cycle % names.length].tint);
      } else uniforms.uTint.value.setRGB(.76,.76,.76);
      points.geometry = item.index === signatureIndex ? signature.geometry : models[item.index];
      const next = item.cycle % 2;
      const step = item.tap.z / (item.index === 3 ? 1.75 : 1.48);
      item.travel = still ? next : MathUtils.clamp(item.startTravel + (next ? step : -step), 0, 1);
      item.turn = still ? item.targetTurn : MathUtils.damp(item.turn, item.targetTurn, 9, dt);
      item.pointer.lerp(item.focus, still ? 1 : 1 - Math.exp(-dt * 12));
      uniforms.uMode.value = item.index;
      uniforms.uScale.value = width / 460 * renderer.getPixelRatio();
      uniforms.uPosition.value = still ? 0 : (rect.top + rect.height / 2 - bounds.top) / bounds.height - .5;
      uniforms.uPointer.value.copy(item.pointer);
      uniforms.uTap.value.copy(item.tap);
      uniforms.uTravel.value = item.travel;
      uniforms.uTurn.value = item.turn;
      renderer.render(scene, camera);
    }
    if (!still) schedule();
  }
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(layer.clientWidth, layer.clientHeight);
    schedule();
  };
  resize();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    if (!visible.size) renderer.clear();
    schedule();
  }, { root: scroller });
  works.forEach(({ button }) => observer.observe(button));
  document.addEventListener('visibilitychange', schedule, { signal });
  window.addEventListener('resize', resize, { signal });
  scroller.addEventListener('scroll', schedule, { passive: true, signal });
  motion.addEventListener('change', schedule, { signal });

  return () => {
    controls.abort();
    observer.disconnect();
    cancelAnimationFrame(request);
    works.forEach(({ button }) => button.remove());
    for (const element of [layer, column]) element.removeAttribute('data-sculptures');
    models.forEach(model => model.dispose());
    signature.geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    surface.remove();
  };
}
