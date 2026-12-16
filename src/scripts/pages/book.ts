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
    if (editing) directory.show();
    else directory.showModal();
    const here = directory.querySelector<HTMLElement>('[aria-current="page"]')!;
    const list = directory.querySelector<HTMLElement>('.book-toc-body')!;
    list.scrollTop = here.offsetTop - (list.clientHeight - here.offsetHeight) / 2;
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
  const fraction = () => Math.min(1, Math.max(0, scroller.scrollTop / (limit() || 1)));
  const progress = () => {
    const value = limit() ? fraction() : 1;
    bar.style.transform = `scaleX(${value})`;
    const percentage = String(Math.round(value * 100));
    if (bar.getAttribute('aria-valuenow') !== percentage) {
      bar.setAttribute('aria-valuenow', percentage);
      ratio.textContent = percentage + '%';
    }
  };
  const remember = () => {
    const value = fraction();
    if (value > 0 && value < .999) {
      localStorage.setItem(BOOKMARK, `${slug}:${value}`);
    } else if (localStorage.getItem(BOOKMARK)?.startsWith(slug + ':')) {
      localStorage.removeItem(BOOKMARK);
    }
  };
  const position = (value: number) => {
    if (editing) scroller.scrollTop = limit() * value;
    else {
      window.lenis!.resize();
      window.lenis!.scrollTo(limit() * value, { immediate: true, force: true });
    }
    progress();
  };
  const resizeType = (size: number) => {
    article.style.setProperty('--book-size', `${size}px`);
    buttons.forEach(button => {
      button.disabled = Number(button.dataset.typeStep) < 0 ? size <= MIN_SIZE : size >= MAX_SIZE;
    });
  };
  const savedSize = Number(localStorage.getItem(TYPE_SIZE));
  if (savedSize) resizeType(savedSize);
  buttons.forEach(button => button.addEventListener('click', () => {
    const value = fraction();
    const size = parseFloat(getComputedStyle(text).fontSize) + Number(button.dataset.typeStep);
    resizeType(size);
    position(value);
    if (!editing) localStorage.setItem(TYPE_SIZE, String(size));
  }, { signal }));
  position(resume);
  if (resume) {
    const y = scroller.scrollTop;
    document.fonts.ready.then(() => {
      if (!signal.aborted && scroller.scrollTop === y) position(resume);
    });
  }
  scroller.addEventListener('scroll', progress, { passive: true, signal });
  if (!editing) {
    scroller.addEventListener('scrollend', remember, { signal });
    window.addEventListener('pagehide', remember, { signal });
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
