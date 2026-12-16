import { readMuseum } from '../../dev/collection.mjs';
import { artworks, paintings } from './works';
import type { Edits } from './edits';
import { pictureSrc, type PictureKey } from './pictures';

export interface ArtPage {
  src: string;
  preview: string;
  width: number;
  height: number;
}

interface RecordData extends ArtPage {
  id: string;
  title: string;
  artist: string;
  url: string;
  source: 'local';
  pageCount?: number;
  pages?: ArtPage[];
}

export interface Artwork extends RecordData {
  field: string;
  picture?: PictureKey;
  href: string;
}

export function artLink(work: Artwork) {
  return {
    href: work.src,
    'data-no-swup': '',
    'aria-haspopup': 'dialog' as const,
    'data-view-art': work.artist,
    'data-profile': work.url,
    'data-width': work.width,
    'data-height': work.height,
  };
}

export function pictureLink(name: PictureKey, locals: App.Locals) {
  if (locals.editing) return {};
  const src = pictureSrc(name, locals.edits.pictures);
  const work = locals.collection.find(item => item.preview === src || item.src === src);
  return work ? artLink(work) : { href: src, 'data-no-swup': '', 'data-view-art': '' };
}

interface MuseumData {
  added: RecordData[];
  changes: Record<string, Partial<RecordData>>;
  display?: string[];
}

export function getCollection(edits: Edits, local: MuseumData = readMuseum()): Artwork[] {
  const featured = new Map(artworks.map((entry,i) => [entry.id,{entry,i}]));
  return [...paintings, ...local.added].map(work => {
    const {id} = work;
    const cover = featured.get(id);
    const field = cover?.entry.field ?? 'art.' + id;
    const saved = edits.restoredArt?.includes(id) ? undefined : local.changes[id];
    const legacy = cover && edits.pictures[75 + cover.i];
    const replacement = saved?.src ? undefined : legacy;
    const item: RecordData = {...work, ...saved};
    if (replacement) {
      item.preview = item.src = replacement;
      item.source = 'local';
      item.url = saved?.url ?? '';
      item.pages = undefined;
      item.pageCount = 1;
    }
    return {
      ...item, id, field, picture:cover?.entry.picture, href:'/gallery/?art='+id,
      title: edits.fields[field + '.title']?.text ?? item.title,
      artist: edits.fields[field + '.role']?.text ?? item.artist,
    };
  });
}

export function getExhibition(edits: Edits): Artwork[] {
  const local: MuseumData = readMuseum();
  const library = new Map(getCollection(edits, local).map(item => [item.id, item]));
  const ids: string[] = local.display ?? artworks.map(art => art.id);
  if (ids.length !== artworks.length || new Set(ids).size !== ids.length) {
    throw new Error('布展清单需要八件不同的作品。');
  }
  return ids.map(id => {
    const item = library.get(id);
    if (!item) throw new Error('馆藏中找不到布展作品 ' + id);
    return item;
  });
}

