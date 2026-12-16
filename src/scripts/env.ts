import type Lenis from 'lenis';

declare global {
  interface Window {
    lenis?: Lenis;
  }
}

export const PHONE_MAX = 767;

export const isTouch = 'ontouchstart' in document.documentElement;

export const isPhoneLayout = () => window.matchMedia(`(max-width: ${PHONE_MAX}px)`).matches;

export const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
