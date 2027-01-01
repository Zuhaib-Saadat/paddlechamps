import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The number of the build stands in the settings and in every error that somebody copies.
process.env.VITE_BUILD ??= process.env.GITHUB_SHA?.slice(0, 7) ?? 'dev';

export default defineConfig({
  base: './', // so that the finished game runs from any folder, for example on GitHub Pages
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
