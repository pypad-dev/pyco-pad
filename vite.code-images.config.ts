import { defineConfig } from 'vite';

// code-images.js: one classic script (not a module, so a question page on another site can load it without any CORS setup) that draws
// the code images of a question page. Built after the pages, into the same folder.
export default defineConfig({
  base: './',
  publicDir: false,
  build: {
    emptyOutDir: false,
    lib: { entry: 'src/code-images-entry.ts', formats: ['iife'], name: 'PycoPadCodeImages', fileName: () => 'code-images.js' },
  },
});
