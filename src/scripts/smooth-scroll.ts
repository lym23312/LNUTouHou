import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './gsap';

export const createSmoothScroll = (wrapper: HTMLElement, content: HTMLElement) => {
  const lenis = new Lenis({
    autoRaf: false,
    wrapper,
    content,
    wheelMultiplier: 0.75,
    duration: 0.95,
    smoothWheel: true,
    easing: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -9 * t)),
  });
  lenis.on('scroll', ScrollTrigger.update);

  const tick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  window.lenis = lenis;

  return () => {
    gsap.ticker.remove(tick);
    lenis.destroy();
  };
};
