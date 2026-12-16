import paintings from './exhibition.json' with { type: 'json' };

const variants = new Map(paintings.map(art => [art.preview, {
  width: art.previewWidth,
  images: [384, 768].filter(width => width < art.previewWidth).map(width => ({
    width, src: `/images/preview/${width}/${art.id}.webp`, original: art.src,
  })),
}]));

export const previewImages = [...variants.values()].flatMap(({ images }) => images);

export function previewAttrs(src: string, sizes = '(max-width: 767px) min(70vw, 256px), 52vw') {
  const entry = variants.get(src);
  if (!entry) return {};
  const candidates = entry.images.map(image => `${image.src} ${image.width}w`);
  candidates.push(`${src} ${entry.width}w`);
  return { srcset: candidates.join(', '), sizes };
}
