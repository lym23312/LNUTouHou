import { CanvasTexture, Texture } from 'three';

export function textureAspect(texture: Texture) {
  const image = texture.image;
  return image instanceof HTMLImageElement
    ? image.naturalWidth / image.naturalHeight
    : image.width / image.height;
}

export async function textureFromPicture(image: HTMLImageElement) {
  await image.decode();
  // SVG uploads can rasterize at the element's CSS size instead of the texture size.
  if (/\.svg(?:[?#]|$)|^data:image\/svg\+xml/i.test(image.currentSrc)) {
    const surface = document.createElement('canvas');
    surface.width = image.naturalWidth;
    surface.height = image.naturalHeight;
    surface.getContext('2d')!.drawImage(image, 0, 0, surface.width, surface.height);
    return new CanvasTexture(surface);
  }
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
