import { savedPosition } from '../page-history';

const BOOKMARK = 'lnu.book.bookmark';
const TYPE_SIZE = 'lnu.book.fontSize';
const NIGHT = 'lnu.book.night';
const MIN_SIZE = 15;
const MAX_SIZE = 26;
let dispose: (() => void) | undefined;

function shelf(root: HTMLElement, last: string, signal: AbortSignal) {
  const display = root.querySelector<HTMLElement>('.book-display')!;
  const links = root.querySelectorAll<HTMLAnchorElement>('[data-open-book]');
  const marked = [...root.querySelectorAll<HTMLAnchorElement>('[data-essay]')]
    .find(link => link.dataset.essay === last);
  if (marked) {
    marked.setAttribute('data-bookmark', '');
    root.querySelector<HTMLElement>('[data-start-label]')!.hidden = true;
    root.querySelector<HTMLElement>('[data-resume-label]')!.hidden = false;
    for (const link of links) {
      link.href = marked.href;
      link.setAttribute('aria-label', `继续阅读《${marked.querySelector('.book-entry-title')!.textContent!.trim()}》`);
    }
  }
  for (const link of links) {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) display.classList.add('is-opening');
    }, { signal });
  }
}

function bindChapterArt(art: SVGSVGElement, scroller: HTMLElement, signal: AbortSignal) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const lines = Array.from(art.querySelectorAll('text'), node => {
    const x = node.getAttribute('x')!;
    const y = node.getAttribute('y')!;
    return { node, x, y, columns: x.split(' ').map(Number), baseline: Number(y) };
  });
  let frame = 0, start = 0, strength = 0;
  let origin = new DOMPoint();
  function settle() {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const {node,x,y} of lines) {
      node.setAttribute('x',x);
      node.setAttribute('y',y);
    }
  }
  function draw(now:number) {
    const t = (now-start)/1050;
    if (t >= 1 || motion.matches || scroller.scrollTop > art.parentElement!.offsetHeight + art.parentElement!.offsetTop) {
      settle();
      return;
    }
    const breeze = Math.sin(Math.PI*t) * (1-t) * strength;
    for (const {node,columns,baseline} of lines) {
      const xx:string[] = [], yy:string[] = [];
      for (const x of columns) {
        const dx = x-origin.x-105*t, dy = baseline-origin.y;
        const flow = breeze * Math.exp(-dx*dx/18200 - dy*dy/5900);
        const phase = .046*x + .071*baseline - 5*t;
        xx.push((x+flow*(1+.42*Math.sin(phase))).toFixed(1));
        yy.push((baseline+flow*(.38*Math.cos(phase)-.31)).toFixed(1));
      }
      node.setAttribute('x',xx.join(' '));
      node.setAttribute('y',yy.join(' '));
    }
    frame = requestAnimationFrame(draw);
  }
  function stir(event:PointerEvent) {
    if (motion.matches) return;
    const matrix = art.getScreenCTM();
    if (!matrix) return;
    origin = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    if (!frame || event.type==='pointerdown') {
      start = performance.now();
      strength = event.type==='pointerdown' ? 30 : 13;
      if (!frame) frame = requestAnimationFrame(draw);
    }
  }
  art.addEventListener('pointermove',stir,{signal,passive:true});
  art.addEventListener('pointerdown',stir,{signal,passive:true});
  signal.addEventListener('abort',settle,{once:true});
}

function read(article: HTMLElement, scroller: HTMLElement, resume: number, signal: AbortSignal, editing = false) {
  bindChapterArt(article.querySelector<SVGSVGElement>('.chapter-art')!,scroller,signal);
  const slug = article.dataset.article!;
  const text = article.querySelector<HTMLElement>('.book-prose')!;
  const bar = article.querySelector<HTMLElement>('.book-progress')!;
  const ratio = article.querySelector<HTMLElement>('.book-page-ratio')!;
  const buttons = article.querySelectorAll<HTMLButtonElement>('[data-type-step]');
  const directory = article.querySelector<HTMLDialogElement>('#book-toc')!;
  const readerScroll = editing ? undefined : window.lenis;
  const switchTheme = article.querySelector<HTMLButtonElement>('[data-night-switch]')!;
  const nightMode = (night: boolean) => {
    article.toggleAttribute('data-night', night);
    switchTheme.setAttribute('aria-pressed', String(night));
    switchTheme.title = night ? '切换到日间阅读' : '切换到夜间阅读';
  };
  nightMode(localStorage.getItem(NIGHT) !== '0');
  switchTheme.addEventListener('click', () => {
    const night = !article.hasAttribute('data-night');
    nightMode(night);
    if (!editing) localStorage.setItem(NIGHT, night ? '1' : '0');
  }, { signal });
  article.querySelector('[data-show-contents]')!.addEventListener('click', () => {
    if (readerScroll) {
      readerScroll.stop();
      directory.showModal();
    } else directory.show();
    const here = directory.querySelector<HTMLElement>('[aria-current="page"]')!;
    const list = directory.querySelector<HTMLElement>('.book-toc-body')!;
    list.scrollTop = here.offsetTop - (list.clientHeight - here.offsetHeight) / 2;
  }, { signal });
  directory.addEventListener('close', () => {
    if (!directory.open) readerScroll?.start();
  }, { signal });
  directory.addEventListener('click', event => {
    const target = event.target as Element;
    const link = target.closest('a');
    if (link?.hasAttribute('aria-current')) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (link || target === directory || target.closest('[data-close-contents]')) directory.close();
  }, { signal });
  if (editing) {
    window.addEventListener('keydown', event => {
      if (event.key === 'Escape' && directory.open) directory.close();
    }, { signal });
  }
  const limit = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const fraction = () => {
    const end = limit();
    if (!end || scroller.scrollTop >= end - 1) return 1;
    return Math.max(0, scroller.scrollTop / end);
  };
  const progress = () => {
    const value = fraction();
    bar.style.transform = `scaleX(${value})`;
    const percentage = value === 1 ? '100' : String(Math.min(99, Math.round(value * 100)));
    if (bar.getAttribute('aria-valuenow') !== percentage) {
      bar.setAttribute('aria-valuenow', percentage);
      ratio.textContent = percentage + '%';
    }
  };
  const remember = () => {
    const value = fraction();
    if (value > 0 && value < 1) {
      localStorage.setItem(BOOKMARK, `${slug}:${value}`);
    } else if (localStorage.getItem(BOOKMARK)?.startsWith(slug + ':')) {
      localStorage.removeItem(BOOKMARK);
    }
  };
  const position = (top: number) => {
    if (readerScroll) {
      readerScroll.resize();
      readerScroll.scrollTo(top, { immediate: true, force: true });
    } else scroller.scrollTop = top;
    progress();
  };
  const resizeType = (size: number) => {
    article.style.setProperty('--book-size', `${size}px`);
    buttons.forEach(button => {
      button.disabled = Number(button.dataset.typeStep) < 0 ? size <= MIN_SIZE : size >= MAX_SIZE;
    });
  };
  const savedSize = Number(localStorage.getItem(TYPE_SIZE));
  if (savedSize) resizeType(Math.max(MIN_SIZE, Math.min(MAX_SIZE, savedSize)));
  buttons.forEach(button => button.addEventListener('click', () => {
    const value = fraction();
    const viewport = scroller.getBoundingClientRect();
    const line = viewport.top + viewport.height / 2;
    const anchor = document.elementFromPoint(viewport.left + viewport.width / 2, line)?.closest('.book-prose > p, .book-prose > h2');
    const before = anchor?.getBoundingClientRect();
    const requested = parseFloat(getComputedStyle(text).fontSize) + Number(button.dataset.typeStep);
    const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, requested));
    resizeType(size);
    if (anchor && before && value > 0 && value < 1) {
      const after = anchor.getBoundingClientRect();
      const offset = (line - before.top) / before.height;
      position(scroller.scrollTop + after.top + offset * after.height - line);
    } else {
      position(limit() * value);
    }
    if (!editing) localStorage.setItem(TYPE_SIZE, String(size));
  }, { signal }));
  position(limit() * resume);
  if (resume) {
    const y = scroller.scrollTop;
    document.fonts.ready.then(() => {
      if (!signal.aborted && scroller.scrollTop === y) position(limit() * resume);
    });
  }
  scroller.addEventListener('scroll', progress, { passive: true, signal });
  if (!editing) {
    scroller.addEventListener('scrollend', remember, { signal });
    window.addEventListener('pagehide', remember, { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) remember();
    }, { signal });
  }
  const observer = new ResizeObserver(progress);
  observer.observe(scroller);
  observer.observe(article);
  return () => {
    observer.disconnect();
    if (directory.open) directory.close();
    if (!editing) remember();
  };
}

export function setupBookEditor(root: HTMLElement) {
  const article = root.querySelector<HTMLElement>('[data-article]');
  if (!article) return;
  const controller = new AbortController();
  const finish = read(article, root, 0, controller.signal, true);
  return () => {
    controller.abort();
    finish();
  };
}

export const book = {
  enter() {
    const scroller = document.querySelector<HTMLElement>('#swup')!;
    const controller = new AbortController();
    const [last, progress] = (localStorage.getItem(BOOKMARK) ?? '').split(':');
    const index = scroller.querySelector<HTMLElement>('.book-shelf');
    let finish: (() => void) | undefined;
    if (index) {
      window.lenis!.scrollTo(0, { immediate: true, force: true });
      shelf(index, last, controller.signal);
    } else {
      const article = scroller.querySelector<HTMLElement>('[data-article]')!;
      const resume = savedPosition()?.progress ?? (article.dataset.article === last ? Number(progress) : 0);
      finish = read(article, scroller, resume, controller.signal);
    }
    dispose = () => {
      controller.abort();
      finish?.();
    };
  },
  leave() {
    dispose?.();
    dispose = undefined;
  },
};
