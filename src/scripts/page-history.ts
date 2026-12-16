import type Swup from 'swup';
import type { MuseumPosition } from './webgl/museum';

export interface GalleryPosition {
  id: string;
  view?: MuseumPosition;
  detailPage?: number;
}

interface PagePosition {
  top: number;
  progress?: number;
  slide?: number;
  gallery?: GalleryPosition;
}

export const savedPosition = (): PagePosition | undefined => history.state?.lnuPosition;

export function restoreScroll(scroller: HTMLElement) {
  const saved = savedPosition();
  if (!saved || saved.progress !== undefined) return;
  const place = () => {
    window.lenis!.resize();
    window.lenis!.scrollTo(saved.top, { immediate: true, force: true });
  };
  place();
  const y = scroller.scrollTop;
  document.fonts.ready.then(() => {
    if (scroller.isConnected && scroller.scrollTop === y) place();
  });
}

export function setupPageHistory(swup: Swup, galleryPosition: () => GalleryPosition | undefined) {
  let entry = history.state.index;
  let leaving = false;
  const departed = new Map<number, PagePosition>();
  const write = (lnuPosition: PagePosition) => history.replaceState({ ...history.state, lnuPosition }, '');
  function snapshot(trigger?: Element) {
    const root = document.getElementById('swup')!;
    const position: PagePosition = { top: root.scrollTop };
    if (root.querySelector('[data-article]')) {
      position.progress = position.top / Math.max(1, root.scrollHeight - root.clientHeight);
    }
    if (root.dataset.swupRoute === 'index') {
      const entries = [...root.querySelectorAll<HTMLAnchorElement>('.home-reel > a')];
      const clicked = trigger?.closest<HTMLAnchorElement>('.p-home-mv a');
      const current = entries.findIndex(link => clicked ? link.href === clicked.href : link.ariaCurrent === 'true');
      if (current >= 0) position.slide = current;
    }
    if (root.dataset.swupRoute === 'gallery') position.gallery = galleryPosition();
    return position;
  }
  swup.hooks.on('visit:start', visit => {
    leaving = true;
    const pos = snapshot(visit.trigger.el);
    if (visit.history.popstate) {
      departed.set(entry, pos);
      const previous = departed.get(history.state.index);
      if (previous) {
        write(previous);
        departed.delete(history.state.index);
      }
    } else {
      for (const key of departed.keys()) if (key > entry) departed.delete(key);
      write(pos);
    }
  });
  swup.hooks.on('visit:abort', () => { leaving = false; });
  swup.hooks.on('page:view', () => {
    leaving = false;
    entry = history.state.index;
  });
  window.addEventListener('pagehide', () => {
    if (!leaving && entry === history.state?.index) write(snapshot());
  });
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat ||
        event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || leaving) return;
    if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable]')) return;
    if (document.querySelector(':is(dialog[open], :popover-open, #mobile-menu[data-open], .art-room[data-reading])')) return;
    const panel = document.querySelector<HTMLDetailsElement>('details[open]');
    if (panel) {
      event.preventDefault();
      panel.open = false;
      return;
    }
    if (history.state?.source === 'swup' && history.state.index > 1) {
      event.preventDefault();
      history.back();
    }
  });
}
