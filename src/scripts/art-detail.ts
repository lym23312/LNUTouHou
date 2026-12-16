export function setupArtDetail(detail: HTMLDialogElement, signal: AbortSignal, editing = false) {
  const picture = detail.querySelector<HTMLButtonElement>('.art-detail-picture')!;
  const image = picture.querySelector('img')!;
  const viewport = detail.querySelector<HTMLElement>('.art-detail-scroll')!;
  const zoom = detail.querySelector<HTMLButtonElement>('[data-zoom]')!;
  let current: HTMLImageElement | undefined;

  function setZoom(large: boolean) {
    viewport.classList.toggle('enlarged', large);
    zoom.setAttribute('aria-pressed', String(large));
    if (!editing) picture.setAttribute('aria-pressed', String(large));
    viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
    viewport.scrollTop = (viewport.scrollHeight - viewport.clientHeight) / 2;
  }
  function setSize(w: number, h: number) {
    picture.style.setProperty('--ratio', String(w / h));
    picture.style.setProperty('--natural', w + 'px');
  }
  function show(preview: string, full: HTMLImageElement, width: number, height: number, alt: string) {
    current = full;
    image.alt = alt;
    image.src = preview;
    picture.replaceChildren(image);
    setSize(width, height);
    setZoom(false);
    return full.decode().then(() => {
      if (signal.aborted || !detail.open || current !== full) return;
      full.alt = alt;
      picture.replaceChildren(full);
      setSize(full.naturalWidth, full.naturalHeight);
    });
  }
  function open(editId?: string) {
    if (editing) {
      picture.dataset.editArt = editId;
      detail.show();
    } else detail.showModal();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      picture.animate([{transform:'scale(.9)',opacity:.45},{transform:'scale(1)',opacity:1}],
        { duration:420, easing:'cubic-bezier(.16,.74,.22,1)' });
    }
  }
  const toggle = () => setZoom(!viewport.classList.contains('enlarged'));
  zoom.addEventListener('click', toggle, {signal});
  if (!editing) picture.addEventListener('click', toggle, {signal});
  detail.querySelector('[data-leave]')!.addEventListener('click', () => detail.close(), {signal});
  viewport.addEventListener('click', event => { if (event.target === viewport) detail.close(); }, {signal});
  return { open, show };
}

export function setupPrints(container: HTMLElement) {
  const links = container.querySelectorAll<HTMLAnchorElement>('a[data-view-art]');
  if (!links.length) return;
  const detail = container.querySelector<HTMLDialogElement>('.art-detail')!;
  const credit = detail.querySelector<HTMLAnchorElement>('.art-detail-credit')!;
  const controller = new AbortController();
  const viewer = setupArtDetail(detail, controller.signal);
  for (const link of links) {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const thumb = link.querySelector('img')!;
      const { viewArt, profile, width, height } = link.dataset;
      credit.textContent = viewArt ?? '';
      if (profile) credit.href = profile;
      else credit.removeAttribute('href');
      const full = new Image();
      full.draggable = false;
      full.src = link.href;
      viewer.open();
      void viewer.show(thumb.currentSrc || thumb.src, full, Number(width) || thumb.naturalWidth,
        Number(height) || thumb.naturalHeight, thumb.alt).catch(() => {
        // Leave the visible preview in place if the original is unavailable.
      });
    }, {signal:controller.signal});
  }
  return () => {
    controller.abort();
    if (detail.open) detail.close();
  };
}
