import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import vm from 'node:vm';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const GLOBAL = read('../dist/grabfile.global.js');

describe('server-side rendering', () => {
  it('imports without a window or document, and exports every function', async () => {
    assert.equal(typeof globalThis.document, 'undefined');
    const core = await import('../dist/index.js');
    assert.deepEqual(Object.keys(core).sort(), [
      'canvasToBlob',
      'extensionFor',
      'sanitizeFilename',
      'save',
      'saveCanvas',
      'saveCsv',
      'saveJson',
      'saveText',
      'saveUrl',
      'supportsPicker',
      'toCsv',
      'typeFor',
    ]);
    const compat = await import('../dist/compat.js');
    assert.deepEqual(Object.keys(compat).sort(), ['download', 'saveAs']);
    assert.equal(core.supportsPicker(), false);
  });

  it('the library imports nothing from node:*', () => {
    for (const file of ['index', 'save', 'helpers', 'filename', 'compat']) {
      assert.doesNotMatch(read(`../dist/${file}.js`), /from ['"]node:/);
    }
  });
});

describe('classic script build', () => {
  it('puts everything, including saveAs and download, on window.grabfile', () => {
    const context = vm.createContext({});
    vm.runInContext(GLOBAL, context);
    const names = Object.keys(context.grabfile).sort();
    assert.ok(names.includes('save') && names.includes('saveAs') && names.includes('download'), names.join());
    assert.equal(context.grabfile.sanitizeFilename('a:b', 'text/csv'), 'a_b.csv');
  });

  it('docs/ has the current classic build (run `npm run docs` after changing src/)', () => {
    assert.equal(read('../docs/grabfile.global.js'), GLOBAL);
  });
});
