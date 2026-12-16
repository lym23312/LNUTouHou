import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { previewImages } from '../src/data/responsive.ts';

function resize({ original, width }) {
  return sharp(resolve('public', '.' + original))
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 83 });
}

export const responsiveImages = {
  name: 'responsive-images',
  hooks: {
    'astro:server:setup'({ server }) {
      const paths = new Map(previewImages.map(image => [image.src, image]));
      server.middlewares.use(async (req, res, next) => {
        const image = paths.get(req.url.split('?')[0]);
        if (!image) return next();
        try {
          const data = await resize(image).toBuffer();
          res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-cache' }).end(data);
        } catch (error) {
          next(error);
        }
      });
    },
    async 'astro:build:done'({ dir, logger }) {
      const root = fileURLToPath(dir);
      for (const folder of new Set(previewImages.map(image => dirname(image.src)))) {
        await mkdir(resolve(root, '.' + folder), { recursive: true });
      }
      for (let i = 0; i < previewImages.length; i += 4) {
        await Promise.all(previewImages.slice(i, i + 4).map(image =>
          resize(image).toFile(resolve(root, '.' + image.src))));
      }
      logger.info(`生成 ${previewImages.length} 张小尺寸预览图`);
    },
  },
};
