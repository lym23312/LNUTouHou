export function printMotion(scroller: HTMLElement) {
  const layer = scroller.querySelector<HTMLElement>('[data-print] .impression');
  if (!layer || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const controller = new AbortController();
  const { signal } = controller;
  let dx = 0, dy = 0, frame = 0;
  const draw = () => {
    frame = 0;
    const progress = Math.min(1, scroller.scrollTop / innerHeight);
    layer.style.setProperty('--drift-x', (dx * 24 - progress * 32) + 'px');
    layer.style.setProperty('--drift-y', (dy * 16 + progress * 65) + 'px');
    layer.style.setProperty('--distance', (1.8 + 3.8 * progress + Math.abs(dy) * 1.5) + 'px');
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
  scroller.addEventListener('pointermove', event => {
    dx = event.clientX / innerWidth - .5;
    dy = event.clientY / innerHeight - .5;
    schedule();
  }, {signal, passive:true});
  scroller.addEventListener('scroll', schedule, {signal, passive:true});
  draw();
  return () => {
    controller.abort();
    cancelAnimationFrame(frame);
  };
}
