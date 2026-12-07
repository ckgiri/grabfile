// Builds the classic <script> file (dist/grabfile.global.js) from src/global.ts.
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

await build({
  entryPoints: [fileURLToPath(new URL('../src/global.ts', import.meta.url))],
  outfile: fileURLToPath(new URL('../dist/grabfile.global.js', import.meta.url)),
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2018',
  legalComments: 'none',
});
// tsc also compiled global.ts as a module; only the bundled file is shipped.
for (const file of ['global.js', 'global.d.ts']) rmSync(new URL(`../dist/${file}`, import.meta.url), { force: true });
