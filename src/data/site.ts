export const artistProfile = { name: 'QIONGYOO', url: 'https://www.pixiv.net/users/74993287' };

export const site = {
  name: 'LNU Touhou',
  tagline: '在幻想与日常之间，留下一点自己的东西。',
  description: 'LNU 东方社的画展与书架。看看东方 Project 同人画，读读 HDC 写下的幻想乡。',
  year: 2026,
  group: '807785547',
  invite: '如果你也喜欢东方，或者只是对它有些好奇，都欢迎来群里坐坐，和大家聊聊天。',
  exhibition: '偶见幻想乡',
  note: `本期展出 ${artistProfile.name} 的东方 Project 油画作品。`,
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

export const hdcLinks = [
  { href: 'https://x.com/luoyueming9', label: 'HDC · X' },
  { href: 'https://www.pixiv.net/users/84505601', label: 'HDC · Pixiv' },
];

export const artistLink = { href: artistProfile.url, label: `${artistProfile.name} · Pixiv` };
export const dispatchLinks = [...hdcLinks, artistLink];

export const friendLinks = [
  { id: 'sau', label: '沈航幻想乡', href: 'https://gensokyo.sau.fan/' },
];

export const archiveLinks = [
  { href: '/works/', label: '画展目录' },
  { href: '/service/', label: '书摘' },
  { href: '/press/', label: '作品出处' },
];
