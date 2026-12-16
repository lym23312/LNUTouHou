const svg = (body: string, w: number, h: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">${body}</svg>`,
  )}`;

export const logoSrc = svg(
  '<rect x="0" y="0" width="10" height="28" fill="#F0F0F0"/>' +
    '<rect x="15" y="8" width="10" height="20" fill="#F0F0F0"/>' +
    '<rect x="30" y="16" width="10" height="12" fill="#F0F0F0"/>',
  40,
  28,
);

export const arrowSrc = svg(
  '<path d="M0 2.5H14.1" stroke="#F0F0F0" stroke-width="0.9"/>' +
    '<path d="M10.7 0.3C11.9 1.4 13.2 2.1 14.7 2.5C13.2 2.9 11.9 3.6 10.7 4.7" stroke="#F0F0F0" stroke-width="0.9"/>',
  15,
  5,
);
