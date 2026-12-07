// Fails when the bundled, minified and gzipped size grows past the limits promised in the README.
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const LIMITS = {
  'grabfile (everything)': { entry: 'index.js', limit: 2500 },
  'save() only': { entry: 'index.js', limit: 1750, uses: 'save' },
  'grabfile/compat': { entry: 'compat.js', limit: 2350 },
  'grabfile.global.js': { entry: 'grabfile.global.js', limit: 3000, raw: true },
};

let failed = false;
for (const [label, { entry, limit, uses, raw }] of Object.entries(LIMITS)) {
  const path = fileURLToPath(new URL(`../dist/${entry}`, import.meta.url));
  const contents = raw
    ? undefined
    : uses
      ? `import { ${uses} } from ${JSON.stringify(path)}; globalThis.x = ${uses};`
      : `export * from ${JSON.stringify(path)};`;
  const result = await build({
    ...(contents ? { stdin: { contents, resolveDir: process.cwd() } } : { entryPoints: [path] }),
    bundle: true,
    minify: true,
    format: raw ? 'iife' : 'esm',
    write: false,
    legalComments: 'none',
  });
  const size = gzipSync(result.outputFiles[0].contents, { level: 9 }).length;
  console.log(`${label}: ${size} bytes minified and gzipped (limit ${limit})`);
  if (size > limit) failed = true;
}
if (failed) process.exitCode = 1;
