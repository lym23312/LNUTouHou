import { defineConfig } from 'astro/config';
import { localEditor } from './dev/editor.mjs';
import { webfonts } from './scripts/webfonts.mjs';
import { exhibitionAssets } from './scripts/exhibition-assets.mjs';
import { responsiveImages } from './scripts/responsive-images.mjs';

export default defineConfig({
  site: 'https://lnutouhou.fun',
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    assets: '_astro',
  },
  devToolbar: { enabled: false },
  integrations: [localEditor, exhibitionAssets, responsiveImages, webfonts],
  vite: {
    cacheDir: process.env.NODE_ENV === 'production' ? 'node_modules/.vite-build' : 'node_modules/.vite',
    build: {
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1200,
    },
  },
});
