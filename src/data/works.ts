import art from './exhibition.json';
import { exhibitCount, pictures, type PictureKey } from './pictures';
import { artistProfile } from './site';

const slots = ['work01','work02','work03','work07','work17','work18','work19','work20','work22','work23'] as const;
const slotKeys = Object.keys(pictures) as PictureKey[];

export const paintings = art.map(painting => ({
  ...painting, artist:artistProfile.name, url:artistProfile.url, source:'local' as const,
}));

export const artworks = paintings.slice(0,exhibitCount).map((painting, index) => ({
  ...painting,
  picture: slots[index],
  exhibit: `exhibit${painting.id}` as const,
  href: `/gallery/?art=${painting.id}`,
  field: `work.${slots[index].slice(4)}`,
}));

export const homeWorks = [
  ...artworks.map(({title, artist, href}) => ({ title, role: artist, href })),
  { title: '小游戏', role: '制作中', href: '/game/' },
  { title: 'Aya 杂感记录', role: 'HDC', href: '/book/' },
].map((work, index) => {
  const picture = slots[index];
  const no = picture.slice(4);
  return {
    ...work, picture, no,
    titleField: picture === 'work23' ? 'book.title' : `work.${no}.title`,
    roleField: picture === 'work23' ? 'book.author' : `work.${no}.role`,
    gallery: slotKeys.filter(key => key.startsWith(`gallery${no}`)),
  };
});

export const additionalCovers = slotKeys.filter(key => pictures[key].n >= 57 && pictures[key].n <= 72);
