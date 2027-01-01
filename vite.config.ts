import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// The number of the build stands in the settings and in every error that somebody copies.
process.env.VITE_BUILD ??= process.env.GITHUB_SHA?.slice(0, 7) ?? 'dev';

/** Writes sw.js, which keeps a copy of exactly these files on the phone (src/offline/worker.js). Its version changes with any of them. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  generateBundle: {
    order: 'post',
    handler(_o, bundle) {
      const sum = createHash('sha256'),
        files = [''];
      for (const f of Object.values(bundle).sort((a, b) => (a.fileName < b.fileName ? -1 : 1))) {
        sum.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source);
        if (f.fileName !== 'index.html') files.push(f.fileName);
      }
      for (const f of readdirSync('public').sort()) {
        sum.update(f).update(readFileSync(`public/${f}`));
        files.push(f);
      }
      const text = readFileSync('src/offline/worker.js', 'utf8'),
        fill = (t: string, mark: string, was: string, now: unknown) => {
          const old = `/* ${mark} */ ${was}`;
          if (!t.includes(old)) throw new Error(`worker.js has no place for ${mark}`);
          return t.replace(old, () => JSON.stringify(now));
        };
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: fill(fill(text, 'files', '[]', files), 'version', "''", sum.update(text).digest('hex').slice(0, 10)),
      });
    },
  },
});

export default defineConfig({
  base: './', // so that the finished game runs from any folder, for example on GitHub Pages
  plugins: [react(), offline()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
