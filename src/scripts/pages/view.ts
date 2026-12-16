import { setupPicture } from '../art-detail';
import type { Artwork } from '../../data/collection';

type Slide = Pick<Artwork, 'id' | 'src' | 'preview' | 'width' | 'height' | 'title' | 'href'> &
  { srcset?: string; sizes?: string };

let cleanup: (() => void) | undefined;

export const view = {
  enter() {
    const root = document.querySelector<HTMLElement>('.art-view')!;
    const works: Slide[] = JSON.parse(root.querySelector('#view-works')!.textContent!);
    const credits = root.querySelectorAll<HTMLElement>('.art-detail-credit');
    const enter = root.querySelector<HTMLAnchorElement>('.view-enter')!;
    const controller = new AbortController();
    const { signal } = controller;
    const { picture, viewport, show } = setupPicture(root, signal);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let pending: HTMLImageElement | undefined;
    let active = 0;

    function display(index: number) {
      active = (index + works.length) % works.length;
      const work = works[active];
      const url = new URL(location.href);
      if (url.searchParams.get('art') !== work.id) {
        url.searchParams.set('art', work.id);
        history.replaceState({ ...history.state, url: url.pathname + url.search }, '', url);
      }
      enter.href = work.href;
      root.dataset.currentArt = work.id;
      root.style.setProperty('--view-ratio', String(work.width / work.height));
      credits.forEach((credit, i) => { credit.hidden = i !== active; });
      if (import.meta.env.DEV) {
        document.querySelector('[data-edit-page]')?.setAttribute('href', work.href + '&edit=1');
      }
      if (pending && !pending.complete) pending.removeAttribute('src');
      const preview = new Image();
      if (work.srcset) {
        preview.sizes = work.sizes!;
        preview.srcset = work.srcset;
        preview.addEventListener('error', () => preview.removeAttribute('srcset'), { once: true });
      }
      preview.src = work.preview;
      const full = pending = new Image();
      full.draggable = false;
      full.decoding = 'async';
      full.src = work.src;
      void show(preview, full, work.width, work.height, work.title).catch(() => {
        // The preview stays visible when the full image is unavailable.
      });
    }

    function step(direction: number) {
      display(active + direction);
      if (!reduced.matches) {
        picture.animate([
          { opacity: .4, transform: `translateX(${direction * 20}px)` },
          { opacity: 1, transform: 'translateX(0)' },
        ], { duration: 320, easing: 'cubic-bezier(.16,.74,.22,1)' });
      }
    }

    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-step]')) {
      button.addEventListener('click', () => step(Number(button.dataset.step)), { signal });
    }
    window.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
          (event.target instanceof Element && event.target.closest('input,select,textarea,[contenteditable]')) ||
          root.closest('[inert]') || viewport.classList.contains('enlarged')) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }, { signal });

    let start: PointerEvent | undefined;
    let swiped = false;
    viewport.addEventListener('pointerdown', event => {
      swiped = false;
      if (!event.isPrimary || event.pointerType === 'mouse' || viewport.classList.contains('enlarged')) return;
      start = event;
    }, { signal });
    viewport.addEventListener('pointercancel', () => { start = undefined; }, { signal });
    viewport.addEventListener('pointerup', event => {
      if (!start || start.pointerId !== event.pointerId) return;
      const dx = event.clientX - start.clientX;
      const dy = event.clientY - start.clientY;
      start = undefined;
      if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      swiped = true;
      step(dx < 0 ? 1 : -1);
    }, { signal });
    viewport.addEventListener('click', event => {
      if (swiped && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, { capture: true, signal });

    root.querySelector('[data-view-close]')!.addEventListener('click', event => {
      if (history.state?.source === 'swup' && history.state.index > 1) {
        event.preventDefault();
        history.back();
      }
    }, { signal });
    const id = new URLSearchParams(location.search).get('art');
    display(Math.max(0, works.findIndex(item => item.id === id)));
    cleanup = () => {
      controller.abort();
      if (pending && !pending.complete) pending.removeAttribute('src');
    };
  },
  leave() {
    cleanup?.();
    cleanup = undefined;
  },
};
