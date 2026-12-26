import {
  MathUtils,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  WebGLRenderer,
} from 'three';
import { gsap } from '../gsap';
import { remPx } from '../env';
import { createFrameLimiter } from './frame-limiter';
import { textureAspect, textureFromPicture } from './picture-texture';

const PLANE = { width: 360, segments: 32 };
const POINTER_EASE = 0.1;
const CLOTH = { ease: 0.08, maxDistance: 220, rotation: 0.1, billow: 10, fold: 24, gather: 0.3, flag: 0.9 };
const WAVE = { amplitude: 14, speed: 3 };
const ENTER = {
  duration: 1.6,
  ease: 'expo.out',
  depth: 700,
  rotationX: -0.7,
  rotationY: 0.9,
  rotationZ: -0.25,
  bend: -260,
  flag: 160,
};
const SHOW = { opacity: 0.15, duration: 0.6, ease: 'power2.out' };
const FOV = 45;

const vertexShader = `
  #define PI 3.141592653589793
  uniform float uTime;
  uniform float uReveal;
  uniform vec2 uSize;
  uniform vec2 uDrag;
  uniform float uDragDistance;
  uniform float uBillow;
  uniform float uFold;
  uniform float uGather;
  uniform float uMoveFlag;
  uniform float uFlag;
  uniform float uFlagSpeed;
  uniform float uEnterFlag;
  uniform float uEnterBend;
  varying vec2 vUv;
  varying float vDepth;

  void main() {
    vUv = uv;
    vec3 p = position;
    float entering = 1.0 - uReveal;
    float pull = min(length(uDrag), 1.0);

    float wave = sin(uv.x * 4.0 + uv.y * 1.5 - uTime * uFlagSpeed) * uv.x;
    p.z += wave * (uFlag + uEnterFlag * max(entering, pull * uMoveFlag));
    p.z += sin(uv.x * PI) * sin(uv.y * PI) * uEnterBend * entering;

    float weight = smoothstep(0.0, 1.0, length(vec2(uv.x - 0.5, 1.0 - uv.y)) / 1.12);
    p.x *= 1.0 - uGather * pull * uv.y * uv.y;
    p.xy += uDrag * uDragDistance / uSize * weight;
    p.z += weight * pull * uBillow;
    p.z += sin(uv.x * PI * 5.0 + uTime * 1.5) * weight * pull * uFold;

    vDepth = clamp(p.z / uBillow, -1.0, 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = `
  uniform sampler2D uTexture;
  uniform float uAlpha;
  varying vec2 vUv;
  varying float vDepth;

  void main() {
    vec3 color = texture2D(uTexture, vUv).rgb * (1.0 - vDepth * 0.25);
    gl_FragColor = vec4(color, uAlpha);
  }
`;

const fitCamera = (camera: PerspectiveCamera) => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.position.z = window.innerHeight / 2 / Math.tan(MathUtils.degToRad(FOV / 2));
  camera.updateProjectionMatrix();
};

export const startWorksCloth = () => {
  const canvas = document.querySelector<HTMLCanvasElement>('.p-works-list-canvas');
  if (!canvas) return null;
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.p-works-list__link')];
  if (!links.length) return null;

  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1, 5000);
  fitCamera(camera);

  const material = new ShaderMaterial({
    uniforms: {
      uTexture: { value: null as Texture | null },
      uAlpha: { value: 0 },
      uSize: { value: new Vector2(1, 1) },
      uDrag: { value: new Vector2() },
      uDragDistance: { value: CLOTH.maxDistance },
      uBillow: { value: CLOTH.billow },
      uFold: { value: CLOTH.fold },
      uGather: { value: CLOTH.gather },
      uMoveFlag: { value: CLOTH.flag },
      uTime: { value: 0 },
      uReveal: { value: 1 },
      uFlag: { value: WAVE.amplitude },
      uFlagSpeed: { value: WAVE.speed },
      uEnterFlag: { value: ENTER.flag },
      uEnterBend: { value: ENTER.bend },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  });
  const geometry = new PlaneGeometry(1, 1, PLANE.segments, PLANE.segments);
  const mesh = new Mesh(geometry, material);
  scene.add(mesh);

  const pointer = { x: 0, y: 0 };
  const lead = { x: 0, y: 0 };
  const trail = { midX: 0, midY: 0, x: 0, y: 0 };
  const uniforms = material.uniforms;

  const followLead = () => {
    trail.midX += (lead.x - trail.midX) * CLOTH.ease;
    trail.midY += (lead.y - trail.midY) * CLOTH.ease;
    trail.x += (trail.midX - trail.x) * CLOTH.ease;
    trail.y += (trail.midY - trail.y) * CLOTH.ease;
  };

  const dragVector = () => {
    const x = (trail.x - lead.x) / CLOTH.maxDistance;
    const y = (trail.y - lead.y) / CLOTH.maxDistance;
    const length = Math.hypot(x, y);
    return length > 1 ? { x: x / length, y: y / length } : { x, y };
  };

  const fitPlane = () => {
    const texture = uniforms.uTexture.value;
    if (!texture) return;
    const ratio = textureAspect(texture);
    const width = Math.min(PLANE.width * remPx(), window.innerHeight * .75 * ratio);
    const height = width / ratio;
    mesh.scale.set(width, height, 1);
    uniforms.uSize.value.set(width, height);
  };
  let visibleLink: HTMLAnchorElement | undefined;
  const show = async (link: HTMLAnchorElement) => {
    const cover = link.querySelector('img')!;
    visibleLink = link;
    const texture = await textureFromPicture(cover).catch(() => null);
    if (!texture) return;
    if (visibleLink !== link) return texture.dispose();
    if (uniforms.uAlpha.value === 0) {
      Object.assign(lead, pointer);
      Object.assign(trail, { midX: pointer.x, midY: pointer.y, ...pointer });
      gsap.fromTo(uniforms.uReveal, { value: 0 }, { value: 1, duration: ENTER.duration, ease: ENTER.ease, overwrite: true });
    }
    uniforms.uTexture.value?.dispose();
    uniforms.uTexture.value = texture;
    fitPlane();
    gsap.to(uniforms.uAlpha, { value: SHOW.opacity, duration: SHOW.duration, ease: SHOW.ease, overwrite: true });
  };

  const hide = () => {
    visibleLink = undefined;
    gsap.to(uniforms.uAlpha, {
      value: 0, duration: SHOW.duration, ease: SHOW.ease, overwrite: true,
      onComplete: () => renderer.clear(),
    });
  };

  const shouldRender = createFrameLimiter();
  const tick = (time: number) => {
    lead.x += (pointer.x - lead.x) * POINTER_EASE;
    lead.y += (pointer.y - lead.y) * POINTER_EASE;
    followLead();
    if (uniforms.uAlpha.value === 0 || !shouldRender(time * 1000)) return;
    const drag = dragVector();
    const entering = 1 - uniforms.uReveal.value;
    const pushBack = ENTER.depth * entering;
    const scale = (camera.position.z + pushBack) / camera.position.z;
    mesh.position.set((lead.x - window.innerWidth / 2) * scale, -(lead.y - window.innerHeight / 2) * scale, -pushBack);
    mesh.rotation.set(
      -drag.y * CLOTH.rotation + ENTER.rotationX * entering,
      -drag.x * CLOTH.rotation + ENTER.rotationY * entering,
      ENTER.rotationZ * entering,
    );
    uniforms.uDrag.value.set(drag.x, -drag.y);
    uniforms.uTime.value = time;
    renderer.render(scene, camera);
  };

  const onPointerMove = (event: PointerEvent) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  };
  const onResize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    fitCamera(camera);
    fitPlane();
  };

  const bindings = links.map((link) => {
    const onEnter = () => show(link);
    link.addEventListener('mouseenter', onEnter);
    link.addEventListener('mouseleave', hide);
    return { link, onEnter };
  });
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('resize', onResize);
  gsap.ticker.add(tick);

  return () => {
    visibleLink = undefined;
    gsap.ticker.remove(tick);
    gsap.killTweensOf([uniforms.uAlpha, uniforms.uReveal]);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('resize', onResize);
    bindings.forEach(({ link, onEnter }) => {
      link.removeEventListener('mouseenter', onEnter);
      link.removeEventListener('mouseleave', hide);
    });
    uniforms.uTexture.value?.dispose();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
};
