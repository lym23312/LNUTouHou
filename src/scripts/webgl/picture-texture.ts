import { Texture } from 'three';

export function textureAspect(texture: Texture) {
  const image = texture.image;
  return image instanceof HTMLImageElement
    ? image.naturalWidth / image.naturalHeight
    : image.width / image.height;
}

export async function textureFromPicture(image: HTMLImageElement) {
  await image.decode();
  // With srcset, naturalWidth is density-adjusted. WebGL needs the bitmap's pixel dimensions.
  const bitmap = image.srcset && typeof createImageBitmap === 'function'
    ? await createImageBitmap(image, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })
    : undefined;
  const texture = new Texture(bitmap ?? image);
  if (bitmap) {
    texture.flipY = false;
    texture.addEventListener('dispose', () => bitmap.close());
  }
  texture.needsUpdate = true;
  return texture;
}
