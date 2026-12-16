const trimSlash = (path: string) => path.replace(/\/$/, '');

export const markCurrentLinks = () => {
  const here = trimSlash(window.location.pathname);
  document.querySelectorAll<HTMLAnchorElement>('.l-header__links a, .l-menu__navigation a').forEach((link) => {
    if (trimSlash(new URL(link.href).pathname) === here) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
};
