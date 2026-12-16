import { readMuseum, readPixiv } from '../../dev/collection.mjs';
import { artworks } from './works';
import type { Edits } from './edits';
import type { PictureKey } from './pictures';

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
  tags: string[];
  source: 'pixiv' | 'local';
  userId?: string;
  pixivId?: string;
  originalTags?: string[];
  followTags?: boolean;
  pageCount?: number;
  pages?: ArtPage[];
}

export interface Artwork extends RecordData {
  field: string;
  picture?: PictureKey;
  href: string;
}

interface MuseumData {
  added: RecordData[];
  changes: Record<string, Partial<RecordData>>;
  display?: string[];
}

export function getCollection(edits: Edits, local: MuseumData = readMuseum()): Artwork[] {
  const works: RecordData[] = readPixiv();
  const catalogue = new Map(works.map(w => [w.id,w]));
  const featured = new Map(artworks.map((entry,i) => [entry.id,{entry,i}]));
  const originals: RecordData[] = works.map(w => ({...w, source:'pixiv', pixivId:w.id}));
  return [...originals, ...local.added].map(work => {
    const {id} = work;
    const cover = featured.get(id);
    const field = cover?.entry.field ?? 'art.' + id;
    const saved = edits.restoredArt?.includes(id) ? undefined : local.changes[id];
    const legacy = cover && edits.pictures[75 + cover.i];
    const replacement = saved?.src ? undefined : legacy;
    const item = {...work, ...saved};
    const ref = item.pixivId && catalogue.get(item.pixivId);
    if (ref && item.source === 'pixiv') {
      item.originalTags = ref.originalTags;
      if (item.followTags || (!saved?.tags && !work.id.startsWith('local-'))) item.tags = ref.tags;
    }
    if (replacement) {
      item.preview = item.src = replacement;
      item.source = 'local';
      item.url = saved?.url ?? '';
      item.tags = saved?.tags ?? [];
      item.originalTags = item.pages = undefined;
      item.userId = item.pixivId = undefined;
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

