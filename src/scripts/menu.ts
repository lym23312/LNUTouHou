import { PHONE_MAX } from './env';

export const setupMenu = () => {
  const menu = document.querySelector<HTMLElement>('#mobile-menu');
  const button = document.querySelector<HTMLButtonElement>('.l-header__menu');
  const label = button?.querySelector<HTMLElement>('.l-header__menu-label');
  const logo = document.querySelector<HTMLAnchorElement>('.l-header__logo');
  if (!menu || !button || !label || !logo) return;
  const controller = new AbortController();
  const { signal } = controller;

  const phone = window.matchMedia(`(max-width: ${PHONE_MAX}px)`);
  let pausedScroll = false;
  let page: HTMLElement | null = null;
  let pageWasInert = false;

  const isOpen = () => menu.hasAttribute('data-open');

  const close = ({ restoreFocus = false } = {}) => {
    if (!isOpen()) return;
    menu.removeAttribute('data-open');
    button.setAttribute('aria-expanded', 'false');
    label.textContent = button.querySelector('[data-label="menu"]')!.textContent;
    if (page) page.inert = pageWasInert;
    page = null;
    if (pausedScroll) window.lenis?.start();
    pausedScroll = false;
    if (restoreFocus) button.focus({ preventScroll: true });
  };

  const toggle = () => {
    if (isOpen()) return close();
    if (!phone.matches) return;
    page = document.querySelector<HTMLElement>('#swup') ?? document.querySelector('main');
    pageWasInert = page?.inert ?? false;
    if (page) page.inert = true;
    pausedScroll = !!(window.lenis && !window.lenis.isStopped);
    if (pausedScroll) window.lenis?.stop();
    menu.scrollTop = 0;
    menu.setAttribute('data-open', '');
    button.setAttribute('aria-expanded', 'true');
    label.textContent = button.querySelector('[data-label="close"]')!.textContent;
  };

  const onKey = (event: KeyboardEvent) => {
    if (!isOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close({ restoreFocus: true });
      return;
    }
    if (event.key !== 'Tab') return;
    const last = menu.querySelector<HTMLElement>('.l-menu__privacy');
    if (!last) return;
    if (event.shiftKey && document.activeElement === logo) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      logo.focus();
    }
  };

  button.addEventListener('click', toggle, {signal});
  logo.addEventListener('click', () => close(), {signal});
  menu.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a')) close();
  }, {signal});
  document.addEventListener('keydown', onKey, {signal});
  phone.addEventListener('change', () => {
    if (!phone.matches) close();
  }, {signal});
  window.addEventListener('popstate', () => close(), {signal});
  return () => {
    close();
    controller.abort();
  };
};
