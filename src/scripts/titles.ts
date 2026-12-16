import { gsap, ScrollTrigger, SplitText } from './gsap';

const DOTS = { duration: 1, ease: 'power3.out' };
const LETTERS = {
  dotDuration: 0.2,
  dotStagger: 0.02,
  revealDelay: 0.12,
  revealDuration: 0.3,
  revealStagger: 0.03,
  ease: 'power2.out',
};
const START = 'top 92%';

const addDotsSpin = (timeline: gsap.core.Timeline, title: HTMLElement) => {
  const box = title.querySelector<HTMLElement>('.c-title-primary__dots');
  if (!box) return;
  const dots = [...box.querySelectorAll<HTMLElement>('.c-title-primary__dot')];
  if (!dots.length) return;

  const boxRect = box.getBoundingClientRect();
  const centerX = boxRect.left + boxRect.width / 2;
  const centerY = boxRect.top + boxRect.height / 2;
  const offsets = dots.map((dot) => {
    const rect = dot.getBoundingClientRect();
    return { x: rect.left + rect.width / 2 - centerX, y: rect.top + rect.height / 2 - centerY };
  });

  const state = { progress: 0 };
  const place = () => {
    const angle = -Math.PI * (1 - state.progress);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    dots.forEach((dot, index) => {
      const { x, y } = offsets[index];
      gsap.set(dot, {
        x: (x * cos - y * sin) * state.progress - x,
        y: (x * sin + y * cos) * state.progress - y,
      });
    });
  };
  place();

  timeline
    .from(box, { opacity: 0, ...DOTS }, 0)
    .to(state, { progress: 1, ...DOTS, onUpdate: place }, 0);
};

const addLetters = (timeline: gsap.core.Timeline, title: HTMLElement) => {
  const text = title.querySelector<HTMLElement>('.c-title-primary__text');
  if (!text) return null;
  const split = SplitText.create(text, { type: 'chars', charsClass: 'char' });
  const glyphs: HTMLElement[] = [];
  const marks: HTMLElement[] = [];
  split.chars.forEach((char) => {
    const glyph = document.createElement('span');
    glyph.className = 'glyph';
    glyph.textContent = char.textContent;
    const mark = document.createElement('span');
    mark.className = 'char-dot';
    char.textContent = '';
    char.append(glyph, mark);
    glyphs.push(glyph);
    marks.push(mark);
  });

  const { revealDelay, revealDuration, revealStagger, ease } = LETTERS;
  timeline
    .fromTo(marks, { opacity: 0 }, { opacity: 1, duration: LETTERS.dotDuration, stagger: LETTERS.dotStagger, ease }, 0)
    .fromTo(glyphs, { opacity: 0 }, { opacity: 1, duration: revealDuration, stagger: revealStagger, ease }, revealDelay)
    .to(marks, { opacity: 0, duration: revealDuration * 0.5, stagger: revealStagger, ease }, revealDelay);
  return split;
};

export const animateTitles = (scroller: HTMLElement, ready: Promise<void>) => {
  const titles = [...scroller.querySelectorAll<HTMLElement>('.c-title-primary')];
  if (!titles.length) return null;

  const items = titles.map((title) => {
    const timeline = gsap.timeline({ paused: true });
    addDotsSpin(timeline, title);
    const split = addLetters(timeline, title);
    return { title, timeline, split, trigger: null as ScrollTrigger | null };
  });

  let cancelled = false;
  ready.then(() => {
    if (cancelled) return;
    items.forEach((item) => {
      item.trigger = ScrollTrigger.create({
        trigger: item.title,
        scroller,
        start: START,
        once: true,
        onEnter: () => item.timeline.play(),
      });
    });
  });

  return () => {
    cancelled = true;
    items.forEach(({ timeline, split, trigger }) => {
      trigger?.kill();
      timeline.kill();
      split?.revert();
    });
  };
};

export const revealTexts = (scroller: HTMLElement, ready: Promise<void>) => {
  const texts = [...scroller.querySelectorAll('.c-text-reveal:not([data-reveal="manual"])')];
  if (!texts.length) return;
  ready.then(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => texts.forEach((text) => text.setAttribute('data-state', 'revealed')));
    });
  });
};

export const revealManualTexts = (root: Element | null) => {
  root?.querySelectorAll('.c-text-reveal[data-reveal="manual"]').forEach((text) => text.setAttribute('data-state', 'revealed'));
};
