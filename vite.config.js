import { defineConfig } from 'vite';

// GitHub Pages servíruje web na /rodina/
export default defineConfig({
  base: process.env.BASE_PATH ?? '/rodina/',
});
