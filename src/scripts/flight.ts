import {
  LinearFilter,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  WebGLRenderer,
  MathUtils,
} from 'three';
import type Swup from 'swup';
import type { Visit } from 'swup';
import { gsap } from './gsap';
import { createFrameLimiter } from './webgl/frame-limiter';
import { textureFromPicture } from './webgl/picture-texture';

const FLIGHT = { duration: 1.4, ease: 'power3.inOut', arc: 0.4 };
const FADE_OUT = { duration: 0.2, easing: 'ease-out' };
const FADE_IN = { duration: 0.9, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' };
const FOV = 45;
const SEGMENTS = 32;

const vertexShader = `
  uniform float uStrength;
  uniform vec2 uDirection;
  uniform vec2 uSize;
  varying vec2 vUv;
  varying float vDepth;

  void main() {
    vUv = uv;
    vec3 p = position;
    float unit = min(uSize.x, uSize.y);
    float along = clamp(abs(dot(uv - 0.5, uDirection)) * 2.0, 0.0, 1.0);
    float curve = along * along;
    p.z += curve * 0.35 * unit * uStrength;
    vDepth = curve * uStrength;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = `
  uniform sampler2D uTexture;
  uniform float uStrength;
  uniform vec2 uDirection;
  uniform vec2 uSize;
  uniform vec2 uImageSize;
  varying vec2 vUv;
  varying float vDepth;

  vec2 cover(vec2 uv) {
    float plane = uSize.x / uSize.y;
    float image = uImageSize.x / uImageSize.y;
    vec2 ratio = vec2(min(plane / image, 1.0), min(image / plane, 1.0));
    return uv * ratio + (1.0 - ratio) * 0.5;
  }

  void main() {
    vec2 uv = (vUv - 0.5) / (1.0 + 0.15 * uStrength) + 0.5;
    uv += uDirection * 0.06 * uStrength;
    uv = cover(uv);
    vec2 split = uDirection * 0.01 * uStrength;
    vec3 color = vec3(
      texture2D(uTexture, uv + split).r,
      texture2D(uTexture, uv).g,
      texture2D(uTexture, uv - split).b
    );
    gl_FragColor = vec4(color * (1.0 - vDepth * 0.2), 1.0);
  }
`;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const toWorld = (rect: DOMRect): Rect => ({
  x: rect.left + rect.width / 2 - window.innerWidth / 2,
  y: -(rect.top + rect.height / 2 - window.innerHeight / 2),
  width: rect.width,
  height: rect.height,
});

const setPageTransition = ({ duration, easing }: { duration: number; easing: string }) => {
  const root = document.documentElement;
  root.style.setProperty('--page-transition-duration', `${duration}s`);
  root.style.setProperty('--page-transition-easing', easing);
};

const resetPageTransition = () => {
  const root = document.documentElement;
  root.style.removeProperty('--page-transition-duration');
  root.style.removeProperty('--page-transition-easing');
};

const createFlight = (image: HTMLImageElement, texture: Texture) => {
  const canvas = document.createElement('canvas');
  canvas.className = 'c-feature-flight';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    texture.dispose();
    canvas.remove();
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 1, 5000);
  camera.position.z = window.innerHeight / 2 / Math.tan(MathUtils.degToRad(FOV / 2));

  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const material = new ShaderMaterial({
    uniforms: {
      uTexture: { value: texture },
      uStrength: { value: 0 },
      uDirection: { value: new Vector2(0, 1) },
      uSize: { value: new Vector2(1, 1) },
      uImageSize: { value: new Vector2(image.naturalWidth, image.naturalHeight) },
    },
    vertexShader,
    fragmentShader,
  });
  const geometry = new PlaneGeometry(1, 1, SEGMENTS, SEGMENTS);
  const mesh = new Mesh(geometry, material);
  scene.add(mesh);

  let current = toWorld(image.getBoundingClientRect());
  const place = (rect: Rect) => {
    current = rect;
    mesh.position.set(rect.x, rect.y, 0);
    mesh.scale.set(rect.width, rect.height, 1);
    material.uniforms.uSize.value.set(rect.width, rect.height);
  };
  place(current);

  const shouldRender = createFrameLimiter();
  const draw = (time: number) => {
    if (shouldRender(time * 1000)) renderer.render(scene, camera);
  };
  gsap.ticker.add(draw);

  return {
    flyTo(target: Element) {
      const from = current;
      const to = toWorld(target.getBoundingClientRect());
      material.uniforms.uDirection.value.set(to.x - from.x, to.y - from.y).normalize();
      const depth = camera.position.z * FLIGHT.arc;
      const state = { t: 0 };
      return gsap.to(state, {
        t: 1,
        duration: FLIGHT.duration,
        ease: FLIGHT.ease,
        onUpdate: () => {
          const lift = Math.sin(state.t * Math.PI);
          place({
            x: gsap.utils.interpolate(from.x, to.x, state.t),
            y: gsap.utils.interpolate(from.y, to.y, state.t),
            width: gsap.utils.interpolate(from.width, to.width, state.t),
            height: gsap.utils.interpolate(from.height, to.height, state.t),
          });
          mesh.position.z = -depth * lift;
          material.uniforms.uStrength.value = lift;
        },
      });
    },
    destroy() {
      gsap.ticker.remove(draw);
      geometry.dispose();
      material.dispose();
      texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
};

type Flight = NonNullable<ReturnType<typeof createFlight>>;

let flight: Flight | null = null;
let landing: Promise<void> | null = null;
let land: (() => void) | null = null;

const holdUntilLanded = () => {
  landing = new Promise((resolve) => {
    land = resolve;
  });
};

const releaseLanding = () => {
  land?.();
  landing = null;
  land = null;
};

export const flightDone = () => landing ?? Promise.resolve();

const takeOff = async (visit: Visit) => {
  const link = visit.trigger.el?.closest('.l-footer__feature');
  if (!link || !visit.animation.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const image = link.querySelector<HTMLImageElement>('.l-footer__image');
  if (!image?.complete || !image.naturalWidth) return;
  const texture = await textureFromPicture(image).catch(() => null);
  if (!texture) return;
  if (visit.done || !image.isConnected) return texture.dispose();
  flight = createFlight(image, texture);
  if (!flight) return;
  window.lenis?.stop();
  setPageTransition(FADE_OUT);
  holdUntilLanded();
};

const touchDown = async () => {
  if (!flight) return;
  const active = flight;
  flight = null;
  const target = document.querySelector('#swup .c-hero__image');
  if (!target) {
    resetPageTransition();
    releaseLanding();
    active.destroy();
    window.lenis?.start();
    return;
  }
  const scroll = window.lenis;
  scroll?.stop();
  await active.flyTo(target);
  releaseLanding();
  setPageTransition(FADE_IN);
  gsap.delayedCall(FADE_IN.duration, () => {
    resetPageTransition();
    active.destroy();
    if (window.lenis === scroll && !document.querySelector('#mobile-menu[data-open]')) scroll?.start();
  });
};

const abort = () => {
  if (!flight) return;
  window.lenis?.start();
  resetPageTransition();
  releaseLanding();
  flight.destroy();
  flight = null;
};

export const attachFeatureFlight = (swup: Swup) => {
  swup.hooks.on('visit:start', takeOff);
  swup.hooks.before('animation:in:start', touchDown);
  swup.hooks.on('visit:abort', abort);
};
