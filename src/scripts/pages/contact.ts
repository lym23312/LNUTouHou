import { createGreeting, greetingDuration } from '../qq-greeting';
import { afterCanvasFonts } from '../canvas-fonts';

let stop: (() => void) | undefined;

async function copyNumber(value: string, isCurrent: () => boolean) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      if (!isCurrent()) return false;
    }
  }
  const field = document.createElement('textarea');
  field.value = value;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;pointer-events:none';
  const previous = document.activeElement;
  document.body.append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, value.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  }
}

export const contact = {
  enter() {
    const button = document.querySelector<HTMLButtonElement>('[data-group-copy]')!;
    const stopGreeting = setupGreeting(button);
    const number = button.querySelector<HTMLElement>('[data-group-number]')!;
    const success = document.querySelector<HTMLElement>('[data-copy-success]')!;
    const failure = document.querySelector<HTMLElement>('[data-copy-failure]')!;
    let timer: number;
    let latestCopy = 0;

    const dismiss = () => {
      button.removeAttribute('data-copied');
      success.hidden = failure.hidden = true;
    };
    const copy = async () => {
      const attempt = ++latestCopy;
      const isCurrent = () => attempt === latestCopy && button.isConnected;
      const copied = await copyNumber(number.textContent!.trim(), isCurrent);
      if (!isCurrent()) return;
      clearTimeout(timer);
      dismiss();
      if (copied) button.setAttribute('data-copied', '');
      else window.getSelection()?.selectAllChildren(number);
      (copied ? success : failure).hidden = false;
      timer = window.setTimeout(dismiss, 3000);
    };

    button.addEventListener('click', copy);
    stop = () => {
      latestCopy++;
      stopGreeting();
      button.removeEventListener('click', copy);
      clearTimeout(timer);
      dismiss();
    };
  },
  leave() {
    stop?.();
    stop = undefined;
  },
};

export function setupGreeting(copyButton?: HTMLButtonElement) {
  const button = document.querySelector<HTMLButtonElement>('[data-qq-greeting]')!;
  const canvas = button.querySelector('canvas')!;
  const source = document.querySelector<HTMLElement>('[data-qq-source]')!;
  const logo = source.querySelector('img')!;
  const context = canvas.getContext('2d')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let shapes:ReturnType<typeof createGreeting> | undefined;
  let progress = 0, target = 0, frame = 0, last = 0;
  const controller = new AbortController();
  const { signal } = controller;

  function draw() {
    shapes?.draw(context,progress);
  }
  function resize() {
    const density = Math.min(3, Math.max(2, devicePixelRatio));
    canvas.width = Math.round(canvas.clientWidth*density);
    canvas.height = Math.round(canvas.clientHeight*density);
    draw();
  }
  function rebuild() {
    const current = createGreeting(source);
    shapes = current;
    button.setAttribute('aria-label',shapes.labels[target]);
    draw();
    afterCanvasFonts(current.fonts, signal, () => {
      if (shapes !== current) return;
      shapes = createGreeting(source);
      draw();
    });
  }
  function step(now:number) {
    frame = 0;
    const dt = Math.max(0,now-last)/greetingDuration;
    last = now;
    progress = reduced.matches ? target : target ? Math.min(1,progress+dt) : Math.max(0,progress-dt);
    draw();
    if (progress!==target) frame=requestAnimationFrame(step);
  }
  function moveTo(next: number) {
    if (target === next) return;
    target = next;
    button.setAttribute('aria-pressed',String(!!target));
    if (shapes) button.setAttribute('aria-label',shapes.labels[target]);
    last = performance.now();
    if (!frame) frame=requestAnimationFrame(step);
  }
  const toggle = () => moveTo(1-target);
  function preview(event: FocusEvent) {
    const field = event.target as HTMLElement;
    moveTo(field.closest('[data-qq-welcome]') ? 1 : 0);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  button.addEventListener('click',toggle,{signal});
  copyButton?.addEventListener('click',toggle,{signal});
  logo.addEventListener('load',rebuild,{signal});
  logo.addEventListener('error',rebuild,{signal});
  if (logo.complete) rebuild();
  const edits = new MutationObserver(rebuild);
  if (source.querySelector('[data-edit]')) {
    source.addEventListener('focusin',preview,{signal});
    edits.observe(source,{subtree:true,childList:true,characterData:true,attributeFilter:['style']});
  }
  return () => {
    controller.abort();
    cancelAnimationFrame(frame);
    observer.disconnect();
    edits.disconnect();
  };
}
