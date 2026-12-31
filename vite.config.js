import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2019',
    rollupOptions: { input: { main: 'index.html', lab: 'lab.html' } }, // the front page, and the ML experiments
  },
});
