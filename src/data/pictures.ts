import exhibition from './exhibition.json';
import { logoSrc } from './icons';

export interface PictureSlot {
  n: number;
  where: string;
  w: number;
  h: number;
  src?: string;
  see_through?: boolean;
  number_in_corner?: boolean;
}

const slot = (n: number, where: string, w: number, h: number, extra: Partial<PictureSlot> = {}): PictureSlot => ({
  n,
  where,
  w,
  h,
  ...extra,
});

const THUMB = [1600, 1000] as const;
const HERO = [310, 406] as const;
export const exhibitCount = 8;

export const pictures = {
  work01: slot(1, '展览入口 1', ...THUMB),
  work02: slot(2, '展览入口 2', ...THUMB),
  work03: slot(3, '展览入口 3', ...THUMB),
  work07: slot(4, '展览入口 4', ...THUMB),
  work17: slot(5, '展览入口 5', ...THUMB),
  work18: slot(6, '展览入口 6', ...THUMB),
  work19: slot(7, '展览入口 7', ...THUMB),
  work20: slot(8, '展览入口 8', ...THUMB),
  work22: slot(9, '小游戏封面', ...THUMB, { src: '/images/preview/game.svg' }),
  work23: slot(10, '书架入口封面', ...THUMB),

  gallery01a: slot(11, 'Work 01 hover slideshow 1', ...THUMB),
  gallery01b: slot(12, 'Work 01 hover slideshow 2', ...THUMB),
  gallery01c: slot(13, 'Work 01 hover slideshow 3', ...THUMB),
  gallery01d: slot(14, 'Work 01 hover slideshow 4', ...THUMB),
  gallery02a: slot(15, 'Work 02 hover slideshow 1', ...THUMB),
  gallery02b: slot(16, 'Work 02 hover slideshow 2', ...THUMB),
  gallery02c: slot(17, 'Work 02 hover slideshow 3', ...THUMB),
  gallery02d: slot(18, 'Work 02 hover slideshow 4', ...THUMB),
  gallery03a: slot(19, 'Work 03 hover slideshow 1', ...THUMB),
  gallery03b: slot(20, 'Work 03 hover slideshow 2', ...THUMB),
  gallery03c: slot(21, 'Work 03 hover slideshow 3', ...THUMB),
  gallery03d: slot(22, 'Work 03 hover slideshow 4', ...THUMB),
  gallery07a: slot(23, 'Work 07 hover slideshow 1', ...THUMB),
  gallery07b: slot(24, 'Work 07 hover slideshow 2', ...THUMB),
  gallery07c: slot(25, 'Work 07 hover slideshow 3', ...THUMB),
  gallery17a: slot(26, 'Work 17 hover slideshow 1', ...THUMB),
  gallery17b: slot(27, 'Work 17 hover slideshow 2', ...THUMB),
  gallery17c: slot(28, 'Work 17 hover slideshow 3', ...THUMB),
  gallery18a: slot(29, 'Work 18 hover slideshow 1', ...THUMB),
  gallery18b: slot(30, 'Work 18 hover slideshow 2', ...THUMB),
  gallery18c: slot(31, 'Work 18 hover slideshow 3', ...THUMB),
  gallery19a: slot(32, 'Work 19 hover slideshow 1', ...THUMB),
  gallery19b: slot(33, 'Work 19 hover slideshow 2', ...THUMB),
  gallery19c: slot(34, 'Work 19 hover slideshow 3', ...THUMB),
  gallery20a: slot(35, 'Work 20 hover slideshow 1', ...THUMB),
  gallery20b: slot(36, 'Work 20 hover slideshow 2', ...THUMB),
  gallery22a: slot(37, 'Work 22 hover slideshow 1', ...THUMB),
  gallery22b: slot(38, 'Work 22 hover slideshow 2', ...THUMB),
  gallery22c: slot(39, 'Work 22 hover slideshow 3', ...THUMB),
  gallery23a: slot(40, 'Work 23 hover slideshow 1', ...THUMB),
  gallery23b: slot(41, 'Work 23 hover slideshow 2', ...THUMB),
  gallery23c: slot(42, 'Work 23 hover slideshow 3', ...THUMB),

  aboutHero: slot(43, '关于我们页首与作品出处页脚', ...HERO),
  aboutLayer: slot(44, '关于我们·立体叠层', 1400, 1000, { see_through: true }),
  aboutPhilosophy1: slot(45, '初识东方', 336, 448),
  aboutPhilosophy2: slot(46, '听几首曲子', 336, 448),
  aboutPhilosophy3: slot(47, '看看画', 336, 448),
  aboutPhilosophy4: slot(48, '写点自己的东西', 336, 448),
  aboutReel: slot(49, '关于我们·画展背景封面', 1920, 1080, {
    number_in_corner: true,
  }),
  aboutPortrait: slot(50, '社团信息横幅', 1280, 719),

  serviceHero: slot(51, '书摘页首与关于我们页脚', ...HERO),
  capability1: slot(52, '博丽的夏', 264, 346),
  capability2: slot(53, '射命丸文·空', 264, 346),
  capability3: slot(54, '梦', 264, 346),
  capability4: slot(55, '随笔·风闻集·壹', 264, 346),

  worksHero: slot(56, '画展目录页首和书摘页脚', 465, 609),
  work04: slot(57, '预留封面 57', ...THUMB),
  work05: slot(58, '预留封面 58', ...THUMB),
  work06: slot(59, '预留封面 59', ...THUMB),
  work08: slot(60, '预留封面 60', ...THUMB),
  work09: slot(61, '预留封面 61', ...THUMB),
  work10: slot(62, '预留封面 62', ...THUMB),
  work11: slot(63, '预留封面 63', ...THUMB),
  work12: slot(64, '预留封面 64', ...THUMB),
  work13: slot(65, '预留封面 65', ...THUMB),
  work14: slot(66, '预留封面 66', ...THUMB),
  work15: slot(67, '预留封面 67', ...THUMB),
  work16: slot(68, '预留封面 68', ...THUMB),
  work21: slot(69, '预留封面 69', ...THUMB),
  work24: slot(70, '预留封面 70', ...THUMB),
  work25: slot(71, '预留封面 71', ...THUMB),
  work26: slot(72, '预留封面 72', ...THUMB),

  pressHero: slot(73, '作品出处页首和画展目录页脚', ...HERO),
  bookCover: slot(74, '书架书封', 2086, 2918, { src: '/images/book/cover.png' }),
  ...Object.fromEntries((import.meta.env.SSR ? exhibition.slice(0,exhibitCount) : []).map((work, i) => [
    'exhibit' + work.id, slot(75 + i, work.title, work.width, work.height, { src: work.src }),
  ])) as Record<`exhibit${string}`, PictureSlot>,
  siteLogo: slot(83, '社团标志', 40, 28, {src: logoSrc}),
  qqLogo: slot(84, 'QQ 企鹅', 28, 32, {src: '/icons/qq.svg'}),
  momijiNote: slot(85, '椛的便签', 1254, 1254, {src: '/images/museum/momiji-note.png'}),
} satisfies Record<string, PictureSlot>;

export type PictureKey = keyof typeof pictures;

const defaults: Record<number, string> = {
  10: '/images/preview/aya.webp', 50: '/images/club/lnu.png', 51: '/images/preview/aya.webp',
};

const blank = (p: PictureSlot) => {
  const size = Math.round(Math.min(p.w, p.h) * (p.number_in_corner ? 0.12 : 0.32));
  const fill = p.see_through
    ? `<rect x="1" y="1" width="${p.w - 2}" height="${p.h - 2}" fill="#d9d9d9" fill-opacity="0.18" stroke="#d9d9d9" stroke-width="2"/>`
    : `<rect width="${p.w}" height="${p.h}" fill="#d9d9d9"/>`;
  const color = p.see_through ? '#f0f0f0' : '#050505';
  const position = p.number_in_corner
    ? `x="${Math.round(p.w * 0.04)}" y="${Math.round(p.h * 0.38)}" text-anchor="start"`
    : 'x="50%" y="50%" text-anchor="middle"';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${p.w}" height="${p.h}" viewBox="0 0 ${p.w} ${p.h}">` +
    fill +
    `<text ${position} fill="${color}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" dominant-baseline="central">${p.n}</text>` +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

function uploads(): Record<number, string> {
  return JSON.parse(document.getElementById('swup')?.dataset.pictures || '{}');
}

export const pictureSrc = (key: PictureKey, overrides = uploads()) => {
  const p: PictureSlot = pictures[key];
  return overrides[p.n] ?? p.src ?? defaults[p.n] ?? blank(p);
};

export const pictureNumber = (key: PictureKey) => pictures[key].n;
