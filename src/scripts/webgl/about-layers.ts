import {
  DoubleSide,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  WebGLRenderer,
} from 'three';
import { gsap } from '../gsap';
import { isPhoneLayout } from '../env';
import { createFrameLimiter } from './frame-limiter';
import { textureAspect, textureFromPicture } from './picture-texture';

const CAMERA_DISTANCE = 10;
const MIN_VIEW_HEIGHT = 3.5;
const MIN_VIEW_WIDTH = 4.2;
const MAX_PIXEL_RATIO = 1.5;
const LAYERS = 24;
const GAP = { desktop: 0.235, phone: 0.155 };
const OPACITY = { front: 0.51, back: 0.72, curve: 8 };
const EDGE = { color: 0x3e3e3e, opacity: 0 };
const START_ANGLE = { az: 66, el: 13 };
const DRAG = { degreesPerHeight: 360, maxElevation: 85, damping: 8 };
const FLOW_SPEED = 0.5;
const FRONT_DURATION = .72;
const RESIZE_DELAY = 150;

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform sampler2D map;
  uniform float opacity;
  varying vec2 vUv;
  void main() {
    vec4 texel = texture2D(map, vUv);
    float alpha = texel.a * opacity;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(texel.rgb, alpha);
  }
`;

class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);

  constructor(private container: HTMLElement, canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    container.appendChild(this.renderer.domElement);
    this.camera.position.set(0, 0, CAMERA_DISTANCE);
    this.resize();
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.container;
    this.renderer.setSize(width, height);
    const aspect = width / height;
    const halfHeight = Math.max(MIN_VIEW_HEIGHT, MIN_VIEW_WIDTH / aspect) / 2;
    const halfWidth = halfHeight * aspect;
    Object.assign(this.camera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight });
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

class LayerStack {
  gap = isPhoneLayout() ? GAP.phone : GAP.desktop;
  backOpacity = OPACITY.back;
  private readonly motion = matchMedia('(prefers-reduced-motion: reduce)');
  private front = false;
  private transition = 0;
  private flow = 0;
  private angle = { ...START_ANGLE };
  private targetAngle = { ...START_ANGLE };
  private readonly group = new Group();
  private texture!: Texture;
  private geometry!: PlaneGeometry;
  private edges!: EdgesGeometry;
  private edgeMaterial!: LineBasicMaterial;
  private dragAbort = new AbortController();

  constructor(private stage: Stage) {}

  init(image: HTMLImageElement, texture: Texture) {
    this.texture = texture;
    const initialAspect = textureAspect(this.texture);
    this.geometry = new PlaneGeometry(2 * initialAspect, 2);
    this.edges = new EdgesGeometry(this.geometry);
    this.edgeMaterial = new LineBasicMaterial({
      color: EDGE.color,
      transparent: true,
      opacity: EDGE.opacity,
      depthWrite: false,
    });

    for (let index = 0; index < LAYERS; index++) {
      const material = new ShaderMaterial({
        uniforms: { map: { value: this.texture }, opacity: { value: 1 } },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      });
      const layer = new Mesh(this.geometry, material);
      layer.add(new LineSegments(this.edges, this.edgeMaterial));
      this.group.add(layer);
    }
    this.stage.scene.add(this.group);
    this.update(0);
    image.addEventListener('load', async () => {
      const src = image.currentSrc;
      const next = await textureFromPicture(image).catch(() => null);
      if (!next) return;
      if (this.dragAbort.signal.aborted || image.currentSrc !== src) return next.dispose();
      this.texture.dispose();
      this.texture = next;
      for (const mesh of this.group.children) {
        (mesh as Mesh<PlaneGeometry, ShaderMaterial>).material.uniforms.map.value = next;
      }
      this.group.scale.x = textureAspect(next) / initialAspect;
    }, { signal: this.dragAbort.signal });
    if (document.documentElement.hasAttribute('data-editing')) {
      const canvas=this.stage.renderer.domElement;
      canvas.dataset.editPicture=image.dataset.picture;
    } else this.listenForGestures();
  }

  private placeLayers(amount: number) {
    const middle = (LAYERS - 1) / 2;
    const facing = MathUtils.euclideanModulo(Math.round(middle - this.flow), LAYERS);
    this.group.children.forEach((child, index) => {
      const layer = child as Mesh<PlaneGeometry, ShaderMaterial>;
      const slot = (index + this.flow) % LAYERS;
      const depth = Math.min(slot / (LAYERS - 1), 1);
      const fade = Math.min(slot, LAYERS - slot, 1);
      const opacity = fade * MathUtils.lerp(this.backOpacity, OPACITY.front, depth ** OPACITY.curve);
      layer.position.z = (slot - middle) * this.gap * (1 - amount);
      layer.material.uniforms.opacity.value = MathUtils.lerp(opacity, index === facing ? 1 : 0, amount);
      layer.visible = amount < 1 || index === facing;
    });
  }

  private applyAngle(amount: number) {
    const { camera } = this.stage;
    const aspect = this.texture.image.width / this.texture.image.height;
    const fit = Math.min(camera.top * .62, camera.right * .92 / aspect);
    const zoom = MathUtils.lerp(1, fit, amount);
    if (camera.zoom !== zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    const azimuth = MathUtils.euclideanModulo(this.angle.az + 180, 360) - 180;
    camera.position.setFromSphericalCoords(
      CAMERA_DISTANCE,
      MathUtils.degToRad(90 - this.angle.el * (1 - amount)),
      MathUtils.degToRad(azimuth * (1 - amount)),
    );
    camera.lookAt(0, 0, 0);
  }

  private listenForGestures() {
    const canvas = this.stage.renderer.domElement;
    const { signal } = this.dragAbort;
    const artwork = canvas.parentElement!.querySelector<HTMLAnchorElement>('a[data-view-art]')!;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'button');
    canvas.setAttribute('aria-label', '细看原作');
    canvas.setAttribute('aria-haspopup', 'dialog');
    canvas.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) artwork.click();
    }, { signal });
    const toggle = canvas.parentElement!.querySelector<HTMLButtonElement>('.layer-front')!;
    toggle.addEventListener('click', () => {
      if (!this.transition) Object.assign(this.targetAngle, this.angle);
      this.front = !this.front;
      toggle.setAttribute('aria-pressed', String(this.front));
    }, { signal });
    let last: PointerEvent | null = null;
    let dragged = false;
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      last = event;
      dragged = false;
      canvas.setPointerCapture(event.pointerId);
    }, { signal });
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== last?.pointerId) return;
      const dx = event.clientX - last.clientX, dy = event.clientY - last.clientY;
      if (!dragged && Math.hypot(dx, dy) < 7) return;
      dragged = true;
      last = event;
      if (this.front) return;
      const degrees = DRAG.degreesPerHeight / canvas.clientHeight;
      this.targetAngle.az -= dx * degrees;
      this.targetAngle.el = MathUtils.clamp(
        this.targetAngle.el + dy * degrees, -DRAG.maxElevation, DRAG.maxElevation,
      );
    }, { signal });
    canvas.addEventListener('lostpointercapture', event => {
      if (event.pointerId === last?.pointerId) last = null;
    }, { signal });
    canvas.addEventListener('click', event => {
      if (!event.detail || !dragged) artwork.click();
    }, { signal });
  }

  update(dt: number) {
    const still = this.motion.matches;
    if (this.front || this.transition > 0) {
      this.transition = still ? Number(this.front)
        : MathUtils.clamp(this.transition + (this.front ? dt : -dt) / FRONT_DURATION, 0, 1);
    } else {
      if (!still) this.flow = (this.flow + dt * FLOW_SPEED) % LAYERS;
      const follow = still ? 1 : 1 - Math.exp(-dt * DRAG.damping);
      this.angle.az += (this.targetAngle.az - this.angle.az) * follow;
      this.angle.el += (this.targetAngle.el - this.angle.el) * follow;
    }
    const amount = MathUtils.smootherstep(this.transition, 0, 1);
    this.placeLayers(amount);
    this.applyAngle(amount);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  }

  dispose() {
    this.dragAbort.abort();
    this.group.children.forEach((child) => ((child as Mesh).material as ShaderMaterial).dispose());
    this.edgeMaterial.dispose();
    this.edges.dispose();
    this.geometry.dispose();
    this.texture.dispose();
  }
}

type Control = 'gap' | 'backOpacity';

const paintProgress = (input: HTMLInputElement) => {
  const min = Number(input.min);
  const progress = (Number(input.value) - min) / (Number(input.max) - min);
  input.style.setProperty('--progress', String(progress));
};

const bindControls = (container: HTMLElement, stack: LayerStack) => {
  container.querySelectorAll<HTMLInputElement>('[data-layer-control]').forEach((input) => {
    const control = input.dataset.layerControl as Control;
    input.value = String(stack[control]);
    paintProgress(input);
    input.addEventListener('input', () => {
      stack[control] = Number(input.value);
      paintProgress(input);
    });
  });
};

export const startAboutLayers = async () => {
  const container = document.querySelector<HTMLElement>('.p-about-introduction__layer');
  if (!container) return null;
  const image = container.querySelector<HTMLImageElement>('img')!;
  const link = container.querySelector<HTMLAnchorElement>('a[data-view-art]');
  image.loading = 'eager';
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!context) {
    if (link) link.hidden = false;
    return null;
  }
  const texture = await textureFromPicture(image).catch(() => null);
  if (!texture || !container.isConnected) {
    texture?.dispose();
    context.getExtension('WEBGL_lose_context')?.loseContext();
    if (link) {
      image.removeAttribute('srcset');
      link.hidden = false;
    }
    return null;
  }
  const stage = new Stage(container, canvas, context);
  const stack = new LayerStack(stage);
  stack.init(image, texture);
  bindControls(container, stack);
  container.setAttribute('data-webgl', 'on');

  const shouldRender = createFrameLimiter();
  let elapsedMs = 0;
  const tick = (time: number, deltaMs: number) => {
    elapsedMs += deltaMs;
    if (!shouldRender(time * 1000)) return;
    stack.update(elapsedMs / 1000);
    elapsedMs = 0;
  };
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) gsap.ticker.add(tick);
    else gsap.ticker.remove(tick);
  });
  observer.observe(container);

  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => stage.resize(), RESIZE_DELAY);
  };
  window.addEventListener('resize', onResize);

  return () => {
    observer.disconnect();
    gsap.ticker.remove(tick);
    clearTimeout(resizeTimer);
    window.removeEventListener('resize', onResize);
    stack.dispose();
    stage.dispose();
    container.removeAttribute('data-webgl');
  };
};
