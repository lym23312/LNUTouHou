import { gsap, ScrollTrigger } from '../gsap';
import { PHONE_MAX } from '../env';

const LIST_RANGE = { start: 'top top', end: 'bottom bottom' };

let media: gsap.MatchMedia | null = null;
let phoneObserver: IntersectionObserver | null = null;

const lowestTop = (visual: HTMLElement) => {
  const top = parseFloat(getComputedStyle(visual).top);
  return window.innerHeight - visual.offsetHeight - top;
};

const updateReveals = (visual: HTMLElement, titles: HTMLElement[], images: HTMLElement[]) => {
  const line = parseFloat(getComputedStyle(visual).top) + visual.offsetHeight / 2;
  const travel = window.innerHeight - line;
  titles.forEach((title, index) => {
    if (index === 0) return;
    const rect = title.getBoundingClientRect();
    const center = rect.top + rect.height / 2;
    const reveal = gsap.utils.clamp(0, 1, (window.innerHeight - center) / travel);
    images[index]?.style.setProperty('--reveal', String(reveal));
  });
};

const watchReveals = (scroller: HTMLElement, visual: HTMLElement, list: HTMLElement) => {
  const titles = [...list.querySelectorAll<HTMLElement>('.p-service-capabilities__title .c-title-primary')];
  const images = [...visual.querySelectorAll<HTMLElement>('.p-service-capabilities__visual-image')];
  if (!titles.length || !images.length) return;
  const update = () => updateReveals(visual, titles, images);
  ScrollTrigger.create({
    trigger: list,
    scroller,
    start: 'top bottom',
    end: 'bottom top',
    onUpdate: update,
    onRefresh: update,
  });
};

const startDesktop = () => {
  const scroller = document.querySelector<HTMLElement>('#swup');
  const visual = document.querySelector<HTMLElement>('.p-service-capabilities__visual');
  const list = document.querySelector<HTMLElement>('.p-service-capabilities__list');
  if (!scroller || !visual || !list) return;
  media = gsap.matchMedia();
  media.add(`(min-width: ${PHONE_MAX + 1}px)`, () => {
    gsap.to(visual, {
      top: () => lowestTop(visual),
      ease: 'none',
      scrollTrigger: {
        trigger: list,
        scroller,
        start: LIST_RANGE.start,
        end: LIST_RANGE.end,
        scrub: true,
        invalidateOnRefresh: true,
      },
    });
    watchReveals(scroller, visual, list);
  });
};

const startPhone = () => {
  const images = document.querySelectorAll<HTMLImageElement>('.p-service-capabilities__image');
  if (!images.length) return;
  phoneObserver = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      phoneObserver?.unobserve(target);
      const image = target as HTMLImageElement;
      const loaded = () => (image.dataset.loaded = 'on');
      if (image.complete) loaded();
      else image.addEventListener('load', loaded, { once: true });
    });
  });
  images.forEach((image) => phoneObserver?.observe(image));
};

export const service = {
  enter() {
    startDesktop();
    startPhone();
  },
  leave() {
    media?.revert();
    media = null;
    phoneObserver?.disconnect();
    phoneObserver = null;
  },
};
