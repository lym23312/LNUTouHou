import type Lenis from 'lenis';

declare global {
  interface Window {
    lenis?: Lenis;
  }
}

export const PHONE_MAX = 767;

export const isTouch = 'ontouchstart' in document.documentElement;

export const isPhoneLayout = () => window.innerWidth < PHONE_MAX;

export const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
