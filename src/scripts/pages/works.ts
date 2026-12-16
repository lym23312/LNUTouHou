import { isTouch, PHONE_MAX } from '../env';

let controller: AbortController | undefined;

function filterCollection(root: HTMLElement, signal: AbortSignal) {
  const controls = root.querySelector<HTMLElement>('.collection-tools')!;
  const wing = controls.querySelector<HTMLSelectElement>('[name="wing"]')!;
  const output = controls.querySelector('output')!;
  const halls = root.querySelectorAll<HTMLElement>('[data-wing]');

  function filter(updateUrl: boolean) {
    let count = 0;
    for (const hall of halls) {
      hall.hidden = !!wing.value && wing.value !== hall.dataset.wing;
      if (!hall.hidden) count += hall.querySelectorAll('.p-works-list__item').length;
    }
    output.value = count + ' 件';
    if (updateUrl) {
      const url = new URL(location.href);
      if (wing.value) url.searchParams.set('wing', wing.value);
      else url.searchParams.delete('wing');
      history.replaceState({ ...history.state, url: url.pathname + url.search }, '', url);
    }

    window.lenis?.resize();
    const scroller = document.getElementById('swup')!;
    const top = root.getBoundingClientRect().top - parseFloat(getComputedStyle(controls).top);
    if (top < -1 || (!updateUrl && wing.value)) {
      if (window.lenis) window.lenis.scrollTo(scroller.scrollTop + top, { immediate: true });
      else scroller.scrollTop += top;
    }
  }

  wing.value = new URLSearchParams(location.search).get('wing') ?? '';
  if (!wing.value) wing.selectedIndex = 0;
  filter(false);
  wing.addEventListener('change', () => filter(true), { signal });
}

export const works = {
  enter() {
    controller = new AbortController();
    const { signal } = controller;
    filterCollection(document.querySelector<HTMLElement>('.collection')!, signal);
    if (isTouch || document.documentElement.hasAttribute('data-editing') ||
        matchMedia(`(max-width: ${PHONE_MAX}px), (prefers-reduced-motion: reduce)`).matches) return;
    void import('../webgl/works-cloth').then(({ startWorksCloth }) => {
      if (signal.aborted) return;
      const stop = startWorksCloth();
      if (stop) signal.addEventListener('abort', stop, { once: true });
    });
  },
  leave() {
    controller?.abort();
  },
};
