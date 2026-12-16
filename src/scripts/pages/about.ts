import { gsap, ScrollTrigger } from '../gsap';
import { isPhoneLayout } from '../env';

const NUANCE_PARALLAX = 20;
const NUANCE_DOTS_TURN = 360;
const PHONE_MEDIA_MARGIN = '50% 0px';

let stopLayers: (() => void) | null = null;
let stopPrinciples: (() => void) | null = null;
let mediaObserver: IntersectionObserver | null = null;
let layerObserver: IntersectionObserver | null = null;
let dotsTrigger: ScrollTrigger | null = null;
let parallax: gsap.core.Tween | null = null;
let run = 0;

const startLayers = async () => {
  const id = run;
  const { startAboutLayers } = await import('../webgl/about-layers');
  if (id !== run) return;
  const stop = await startAboutLayers();
  if (id !== run) {
    stop?.();
    return;
  }
  stopLayers = stop;
};

const startPrinciples = async () => {
  const id = run;
  const { startAboutPrinciples } = await import('../webgl/about-principles');
  if (id !== run) return;
  stopPrinciples = startAboutPrinciples();
  if (stopPrinciples) ScrollTrigger.refresh();
  else watchPhoneMedia();
};

const watchPhoneMedia = () => {
  if (!isPhoneLayout()) return;
  const boxes = [...document.querySelectorAll<HTMLElement>('.p-about-philosophy__principle-media')];
  if (!boxes.length) return;
  mediaObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        const poster = target.querySelector<HTMLImageElement>('.p-about-philosophy__principle-poster');
        if (!poster || poster.getAttribute('src')) return;
        poster.addEventListener('load', () => (poster.dataset.loaded = 'on'), { once: true });
        if (poster.dataset.srcset) poster.srcset = poster.dataset.srcset;
        poster.src = poster.dataset.src ?? '';
      });
    },
    { rootMargin: PHONE_MEDIA_MARGIN },
  );
  boxes.forEach((box) => mediaObserver?.observe(box));
};

const animateNuance = () => {
  const scroller = document.querySelector<HTMLElement>('#swup');
  const nuance = document.querySelector<HTMLElement>('.p-about-why-web__nuance');
  const media = nuance?.querySelector<HTMLElement>('.p-about-why-web__nuance-media');
  if (!scroller || !nuance || !media) return;

  const dots = nuance.querySelector<HTMLElement>('.p-about-why-web__nuance-dots');
  if (dots) {
    dotsTrigger = ScrollTrigger.create({
      trigger: nuance,
      scroller,
      start: 'top bottom',
      end: 'bottom top',
      onUpdate: (self) => dots.style.setProperty('--nuance-dots-rotation', `${self.progress * NUANCE_DOTS_TURN}deg`),
    });
  }

  parallax = gsap.fromTo(
    media,
    { yPercent: -NUANCE_PARALLAX },
    {
      yPercent: NUANCE_PARALLAX,
      ease: 'none',
      scrollTrigger: { trigger: nuance, scroller, start: 'top bottom', end: 'bottom top', scrub: true },
    },
  );
};

export const about = {
  enter() {
    const stack = document.querySelector('.p-about-introduction__layer')!;
    layerObserver = new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      startLayers();
    }, { rootMargin: '50% 0px' });
    layerObserver.observe(stack);
    startPrinciples();
    animateNuance();
  },
  leave() {
    layerObserver?.disconnect();
    layerObserver = null;
    mediaObserver?.disconnect();
    mediaObserver = null;
    run += 1;
    stopLayers?.();
    stopLayers = null;
    stopPrinciples?.();
    stopPrinciples = null;
    dotsTrigger?.kill();
    dotsTrigger = null;
    parallax?.scrollTrigger?.kill();
    parallax?.kill();
    parallax = null;
  },
};
