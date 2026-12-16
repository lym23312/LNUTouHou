export function setupPicture(detail: HTMLElement, signal: AbortSignal, editing = false) {
  const picture = detail.querySelector<HTMLButtonElement>('.art-detail-picture')!;
  const viewport = detail.querySelector<HTMLElement>('.art-detail-scroll')!;
  const zoom = detail.querySelector<HTMLButtonElement>('[data-zoom]')!;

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
  function show(preview: string | HTMLImageElement, full: HTMLImageElement, width: number, height: number, alt: string) {
    const image = typeof preview === 'string' ? new Image() : preview;
    image.draggable = false;
    image.alt = alt;
    if (typeof preview === 'string') image.src = preview;
    picture.replaceChildren(image);
    setSize(width, height);
    setZoom(false);
    return full.decode().then(() => {
      if (signal.aborted || (detail instanceof HTMLDialogElement && !detail.open) || picture.firstElementChild !== image) return;
      full.alt = alt;
      picture.replaceChildren(full);
      setSize(full.naturalWidth, full.naturalHeight);
    });
  }
  const toggle = () => setZoom(!viewport.classList.contains('enlarged'));
  zoom.addEventListener('click', toggle, {signal});
  if (!editing) picture.addEventListener('click', toggle, {signal});
  return { picture, viewport, show };
}

export function setupArtDetail(detail: HTMLDialogElement, signal: AbortSignal, editing = false) {
  const { picture, viewport, show } = setupPicture(detail, signal, editing);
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
  detail.querySelector('[data-leave]')!.addEventListener('click', () => detail.close(), {signal});
  detail.addEventListener('close', () => {
    if (!detail.open) picture.replaceChildren();
  }, {signal});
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
  let pending: HTMLImageElement | undefined;
  function cancelPending() {
    if (pending && !pending.complete) pending.removeAttribute('src');
    pending = undefined;
  }
  detail.addEventListener('close', () => {
    if (!detail.open) cancelPending();
  }, {signal:controller.signal});
  for (const link of links) {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const thumb = link.querySelector('img')!;
      const { viewArt, profile, width, height } = link.dataset;
      credit.textContent = viewArt ?? '';
      if (profile) credit.href = profile;
      else credit.removeAttribute('href');
      cancelPending();
      const full = pending = new Image();
      full.draggable = false;
      full.src = link.href;
      viewer.open();
      const preview = thumb.currentSrc || thumb.src || thumb.dataset.src || link.href;
      void viewer.show(preview, full, Number(width) || thumb.naturalWidth || thumb.width,
        Number(height) || thumb.naturalHeight || thumb.height, thumb.alt).catch(() => {
        // Leave the visible preview in place if the original is unavailable.
      });
    }, {signal:controller.signal});
  }
  return () => {
    controller.abort();
    cancelPending();
    if (detail.open) detail.close();
  };
}
