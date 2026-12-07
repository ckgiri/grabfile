import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { download, saveAs } from '../dist/compat.js';
import { install, uninstall } from './fake-browser.js';

afterEach(uninstall);

const hasBom = async (blob) => new Uint8Array(await blob.arrayBuffer())[0] === 0xef;

describe('saveAs (file-saver)', () => {
  it('saves a Blob under a name', async () => {
    const env = install();
    const blob = new Blob(['hello'], { type: 'text/plain;charset=utf-8' });
    assert.deepEqual(await saveAs(blob, 'hello world.txt'), { method: 'download', cancelled: false });
    assert.equal(env.last().download, 'hello world.txt');
    assert.equal(env.last().blob, blob);
  });

  it("uses a File's name, or 'download'", async () => {
    const env = install();
    await saveAs(new File(['x'], 'cat.png', { type: 'image/png' }));
    assert.equal(env.last().download, 'cat.png');
    await saveAs(new Blob(['x']));
    assert.equal(env.last().download, 'download');
  });

  it('adds a BOM with autoBom only to UTF-8 text types, like file-saver', async () => {
    const env = install();
    await saveAs(new Blob(['x'], { type: 'text/csv;charset=utf-8' }), 'a.csv', { autoBom: true });
    assert.equal(await hasBom(env.last().blob), true);
    await saveAs(new Blob(['x'], { type: 'image/svg+xml; charset=UTF-8' }), 'a.svg', { autoBom: true });
    assert.equal(await hasBom(env.last().blob), true);
    await saveAs(new Blob(['x'], { type: 'text/csv' }), 'a.csv', { autoBom: true });
    assert.equal(await hasBom(env.last().blob), false);
    await saveAs(new Blob(['x'], { type: 'text/csv;charset=utf-8' }), 'a.csv');
    assert.equal(await hasBom(env.last().blob), false);
    await saveAs(new Blob(['x'], { type: 'text/csv;charset=utf-8' }), 'a.csv', {});
    assert.equal(await hasBom(env.last().blob), false);
  });

  it('accepts the old boolean third argument, where true means "no BOM"', async () => {
    const env = install();
    await saveAs(new Blob(['x'], { type: 'text/plain;charset=utf-8' }), 'a.txt', false);
    assert.equal(await hasBom(env.last().blob), true);
    await saveAs(new Blob(['x'], { type: 'text/plain;charset=utf-8' }), 'a.txt', true);
    assert.equal(await hasBom(env.last().blob), false);
  });

  it('downloads a URL string', async () => {
    const env = install();
    globalThis.fetch = async () => new Response('img', { headers: { 'content-type': 'image/png' } });
    await saveAs('https://example.com/cat.png', 'kitty.png');
    assert.equal(env.last().download, 'kitty.png');
    assert.equal(await env.last().blob.text(), 'img');
  });
});

describe('download (downloadjs)', () => {
  it('saves text with a name and MIME type', async () => {
    const env = install();
    await download('hello world', 'hello.txt', 'text/plain');
    assert.equal(env.last().download, 'hello.txt');
    assert.equal(env.last().blob.type, 'text/plain;charset=utf-8');
    assert.equal(await env.last().blob.text(), 'hello world');
  });

  it('saves Blobs and bytes', async () => {
    const env = install();
    await download(new Blob(['x'], { type: 'image/png' }), 'a.png', 'image/png');
    assert.equal(env.last().blob.type, 'image/png');
    await download(new Uint8Array([1, 2]), 'a.bin');
    assert.equal(env.last().blob.type, 'application/octet-stream');
  });

  it('decodes base64 and plain data URLs', async () => {
    const env = install();
    await download('data:image/png;base64,AQID', 'dot.png');
    assert.equal(env.last().blob.type, 'image/png');
    assert.deepEqual([...new Uint8Array(await env.last().blob.arrayBuffer())], [1, 2, 3]);
    await download('data:text/plain,hello%20world', 'h.txt');
    assert.equal(await env.last().blob.text(), 'hello world');
    await download('data:,x', 'x', 'text/csv');
    assert.equal(env.last().blob.type, 'text/csv');
    assert.equal(env.last().download, 'x.csv');
    await download('data:,y');
    assert.equal(env.last().blob.type, 'text/plain;charset=us-ascii');
  });

  it('downloads a URL given as the only argument', async () => {
    const env = install();
    globalThis.fetch = async () => new Response('zip', { headers: { 'content-type': 'application/zip' } });
    await download('/files/archive.zip');
    assert.equal(env.last().download, 'archive.zip');
  });

  it('saves a single string with spaces as text, not as a URL', async () => {
    const env = install();
    await download('just some text');
    assert.equal(env.last().download, 'download.txt');
    assert.equal(await env.last().blob.text(), 'just some text');
  });
});
