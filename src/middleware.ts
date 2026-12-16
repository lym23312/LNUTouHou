import { getCollection, getExhibition } from './data/collection';
import { defineMiddleware } from 'astro:middleware';
import { editsForPage, readEdits } from '../dev/editor.mjs';

export const onRequest = defineMiddleware(({ locals, url }, next) => {
  locals.editing = import.meta.env.DEV && url.searchParams.get('edit') === '1';
  const edits = readEdits();
  locals.editPath = url.pathname.replace(/\/?$/, '/');
  locals.edits = editsForPage(edits, locals.editPath);
  const selected = locals.exhibition = getExhibition(locals.edits);
  const pictures = locals.edits.pictures;
  selected.forEach((art,i)=>pictures[i+1] ??= art.preview);
  const covers: Record<number, number> = {43:9, 44:10, 45:13, 46:11, 47:18, 48:12, 49:20, 52:16, 53:6, 54:14, 55:17, 56:5, 73:7};
  const collection = locals.collection = getCollection(locals.edits);
  for (const [slot,n] of Object.entries(covers)) pictures[Number(slot)] ??= collection[n-1].preview;
  for (let n=75;n<=82;n++) delete pictures[n];
  locals.menuFields = editsForPage(edits, 'menu').fields;
  return next();
});
