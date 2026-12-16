import { getExhibition } from './data/collection';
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
  const covers = {43:4, 44:1, 45:0, 46:7, 47:3, 48:2, 49:7, 52:0, 53:2, 54:5, 55:1, 56:6, 73:5};
  for (const [slot,i] of Object.entries(covers)) pictures[Number(slot)] ??= selected[i].preview;
  for (let n=75;n<=82;n++) delete pictures[n];
  locals.menuFields = editsForPage(edits, 'menu').fields;
  return next();
});
