import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // so that the finished game runs from any folder, for example on GitHub Pages
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
