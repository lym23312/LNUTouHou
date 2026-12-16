import { isTouch, PHONE_MAX } from '../env';

const normalize = (term: string) => term.normalize('NFKC').toLowerCase();
let controller: AbortController | undefined;

function filterCollection(root: HTMLElement, signal: AbortSignal) {
  const controls = root.querySelector<HTMLElement>('.collection-tools')!;
  const query = controls.querySelector('input')!;
  const tag = controls.querySelector<HTMLSelectElement>('[name="tag"]')!;
  const wing = controls.querySelector<HTMLSelectElement>('[name="wing"]')!;
  const clear = controls.querySelector<HTMLButtonElement>('[data-clear]')!;
  const output = controls.querySelector('output')!;
  const empty = root.querySelector<HTMLElement>('.collection-empty')!;
  const halls = Array.from(root.querySelectorAll<HTMLElement>('[data-wing]'), hall => ({
    hall,
    items: Array.from(hall.querySelectorAll<HTMLElement>('[data-art-id]'), item => ({
      item,
      tags: Array.from(item.querySelectorAll<HTMLElement>('[data-tag]'), button => button.dataset.tag!),
      labels: item.querySelector<HTMLElement>('.p-works-list__contents')!,
    })),
  }));

  function filter(updateUrl = true) {
    const terms = normalize(query.value).split(/\s+/).filter(Boolean);
    let count = 0;
    for (const { hall, items } of halls) {
      const before = count;
      if (!wing.value || wing.value === hall.dataset.wing) {
        for (const { item, tags, labels } of items) {
          const haystack = normalize([item.dataset.artId, labels.textContent, item.dataset.originalTags, ...tags].join(' '));
          item.hidden = (!!tag.value && !tags.includes(tag.value)) || !terms.every(term => haystack.includes(term));
          if (!item.hidden) count++;
        }
      }
      hall.hidden = count === before;
    }
    empty.hidden = count > 0;
    clear.disabled = !query.value && !tag.value && !wing.value;
    output.value = count + ' 件';
    if (updateUrl) {
      const url = new URL(location.href);
      for (const [name, value] of [['q', query.value.trim()], ['tag', tag.value], ['wing', wing.value]]) {
        if (value) url.searchParams.set(name, value);
        else url.searchParams.delete(name);
      }
      history.replaceState({ ...history.state, url: url.pathname + url.search }, '', url);
    }

    window.lenis?.resize();
    const scroller = document.getElementById('swup')!;
    const top = root.getBoundingClientRect().top - parseFloat(getComputedStyle(controls).top);
    if (top < -1 || (!updateUrl && !clear.disabled)) {
      if (window.lenis) window.lenis.scrollTo(scroller.scrollTop + top, { immediate: true });
      else scroller.scrollTop += top;
    }
  }

  const params = new URLSearchParams(location.search);
  query.value = params.get('q') ?? '';
  wing.value = params.get('wing') ?? '';
  tag.value = params.get('tag') ?? '';
  if (!wing.value) wing.selectedIndex = 0;
  if (!tag.value) {
    tag.selectedIndex = 0;
    if (params.get('tag')) query.value = (query.value + ' ' + params.get('tag')).trim();
  }
  filter(false);
  query.addEventListener('input', () => filter(), { signal });
  tag.addEventListener('change', () => filter(), { signal });
  wing.addEventListener('change', () => filter(), { signal });
  clear.addEventListener('click', () => {
    query.value = tag.value = wing.value = '';
    filter();
  }, { signal });
  root.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-tag]');
    if (!button) return;
    tag.value = button.dataset.tag!;
    button.closest('details')!.open = false;
    filter();
    tag.focus({ preventScroll: true });
  }, { signal });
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
