export const site = {
  name: 'LNU Touhou',
  tagline: '在幻想与日常之间，留下一点自己的东西。',
  description: 'LNU 东方社的画展与书架。看看东方 Project 同人画，读读 HDC 写下的幻想乡。',
  year: 2026,
  group: '807785547',
  invite: '如果你也喜欢东方，或者只是对它有些好奇，都欢迎来群里坐坐，和大家聊聊天。',
  exhibition: '偶见幻想乡',
  note: '平时逛 Pixiv 的时候，遇到喜欢的画我总会顺手收藏起来，偶尔也会翻出来重新看看。至于为什么选了这些画，大概是因为每次看到它们，我都觉得自己还愿意再多看一会儿。',
};

export const pageTitle = (page?: string) =>
  page ? `${page} | ${site.name}` : `${site.name} | LNU 东方社`;

export const navigation = [
  { href: '/about/', label: '關於我們' },
  { href: '/gallery/', label: '艺术馆' },
  { href: '/book/', label: '書架' },
  { href: '/game/', label: '小遊戲' },
  { href: '/contact/', label: '加入我們', contact: true },
];

export const dispatchLinks = [
  { href: 'https://x.com/luoyueming9', label: 'HDC · X' },
  { href: 'https://www.pixiv.net/users/84505601', label: 'HDC · Pixiv' },
];

export const archiveLinks = [
  { href: '/works/', label: '画展目录' },
  { href: '/service/', label: '书摘' },
  { href: '/press/', label: '作品出处' },
];
