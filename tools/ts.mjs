// Lets plain Node run the game's TypeScript (tests and tools): node --import ./tools/ts.mjs <file.ts>
// Newer Node builds do this by themselves, but some Linux packages leave it out. Uses the transformer that comes with Vite.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'rolldown/utils';

registerHooks({
  load(url, context, next) {
    if (!/\.tsx?$/.test(url)) return next(url, context);
    const file = fileURLToPath(url),
      out = transformSync(file, readFileSync(file, 'utf8'), { sourcemap: true });
    if (out.errors?.length) throw new Error(out.errors.map(e => e.message ?? e).join('\n'));
    const map = out.map
      ? `\n//# sourceMappingURL=data:application/json;base64,${Buffer.from(JSON.stringify(out.map)).toString('base64')}`
      : '';
    return { format: 'module', source: out.code + map, shortCircuit: true };
  },
});
