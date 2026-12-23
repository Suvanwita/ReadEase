import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, 'src/content/index.js'),
      name: 'ReadEaseContent',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
  },
});
