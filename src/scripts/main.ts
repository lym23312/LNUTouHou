import Swup from 'swup';
import SwupHeadPlugin from '@swup/head-plugin';
import SwupPreloadPlugin from '@swup/preload-plugin';
import { createSmoothScroll } from './smooth-scroll';
import { setupMenu } from './menu';
import { markCurrentLinks } from './current-links';
import { animateTitles, revealTexts } from './titles';
import { attachFeatureFlight, flightDone } from './flight';
import { routes } from './routes';
import { printMotion } from './print-motion';
import { restoreScroll, setupPageHistory } from './page-history';
import { gallery } from './pages/gallery';
import { setupPrints } from './art-detail';

let stopScroll: (() => void) | null = null;
let stopTitles: (() => void) | null = null;
let stopPrint: (() => void) | undefined;
let stopMenu: (() => void) | undefined;
let stopPrints: (() => void) | undefined;
let route = '';

const enterPage = () => {
  stopMenu = setupMenu();
  if (import.meta.env.DEV) {
    document.querySelector('[data-edit-page]')?.setAttribute('href', '?edit=1');
  }
  markCurrentLinks();
  const container = document.querySelector<HTMLElement>('#swup');
  if (!container) return;
  const content = container.querySelector<HTMLElement>('[data-lenis="main"]');
  if (!content) return;
  stopScroll = createSmoothScroll(container, content);
  const ready = flightDone();
  stopTitles = animateTitles(container, ready);
  revealTexts(container, ready);
  stopPrint = printMotion(container);
  stopPrints = setupPrints(container);
  route = container.dataset.swupRoute ?? '';
  routes[route]?.enter();
  restoreScroll(container);
};

const leavePage = () => {
  stopPrints?.();
  stopMenu?.();
  stopPrint?.();
  stopPrint = undefined;
  routes[route]?.leave();
  stopTitles?.();
  stopTitles = null;
  stopScroll?.();
  stopScroll = null;
};

const settleBeforeFadeIn = async () => {
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 600))]);
};

const startPageTransitions = () => {
  const swup = new Swup({
    containers: ['.l-header', '#mobile-menu', '#swup'],
    animationSelector: '[data-transition]',
    animateHistoryBrowsing: true,
    plugins: [new SwupHeadPlugin(), new SwupPreloadPlugin({ preloadInitialPage: false })],
  });
  swup.hooks.before('content:replace', leavePage);
  swup.hooks.before('animation:in:start', settleBeforeFadeIn);
  swup.hooks.on('page:view', enterPage);
  setupPageHistory(swup, gallery.position);
  attachFeatureFlight(swup);
};

const boot = () => {
  if (import.meta.env.DEV && document.documentElement.hasAttribute('data-editing')) {
    void import('./editor');
    return;
  }
  startPageTransitions();
  enterPage();
};

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
