import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { canvasToBlob, save, supportsPicker } from '../dist/index.js';
import { IOS_CHROME, IOS_SAFARI, IOS_WEBVIEW, fakeCanvas, fakePicker, install, uninstall } from './fake-browser.js';

afterEach(uninstall);

const bytes = async (blob) => [...new Uint8Array(await blob.arrayBuffer())];

describe('save: data types', () => {
  it('saves text as UTF-8 text/plain', async () => {
    const env = install();
    const result = await save('Héllo', 'hello');
    assert.deepEqual(result, { method: 'download', cancelled: false });
    const { download, blob } = env.last();
    assert.equal(download, 'hello.txt');
    assert.equal(blob.type, 'text/plain;charset=utf-8');
    assert.equal(await blob.text(), 'Héllo');
  });

  it('takes the type of text from the file name', async () => {
    const env = install();
    await save('a,b\n1,2', 'table.csv');
    assert.equal(env.last().blob.type, 'text/csv;charset=utf-8');
    await save('<svg/>', 'icon.svg');
    assert.equal(env.last().blob.type, 'image/svg+xml;charset=utf-8');
    await save('{}', 'x.json', { type: 'application/json; charset=utf-8' });
    assert.equal(env.last().blob.type, 'application/json; charset=utf-8');
  });

  it('saves objects, arrays, numbers and null as pretty JSON', async () => {
    const env = install();
    await save({ hello: 'world' }, 'data');
    assert.equal(env.last().download, 'data.json');
    assert.equal(env.last().blob.type, 'application/json;charset=utf-8');
    assert.equal(await env.last().blob.text(), '{\n  "hello": "world"\n}');
    await save([1, 2]);
    assert.equal(env.last().download, 'download.json');
    await save(42, 'n');
    assert.equal(await env.last().blob.text(), '42');
    await save(null, 'nothing');
    assert.equal(await env.last().blob.text(), 'null');
  });

  it('does not take the file name from a plain object', async () => {
    const env = install();
    await save({ name: 'Ada' });
    assert.equal(env.last().download, 'download.json');
  });

  it('saves ArrayBuffers, typed arrays and DataViews as bytes', async () => {
    const env = install();
    const buffer = new Uint8Array([1, 2, 3]).buffer;
    await save(buffer, 'a.bin');
    assert.equal(env.last().blob.type, 'application/octet-stream');
    assert.deepEqual(await bytes(env.last().blob), [1, 2, 3]);
    await save(new Uint16Array([1]), 'b');
    assert.deepEqual(await bytes(env.last().blob), [1, 0]);
    await save(new DataView(buffer, 1), 'c.png');
    assert.equal(env.last().blob.type, 'image/png');
    assert.deepEqual(await bytes(env.last().blob), [2, 3]);
  });

  it('keeps a Blob as it is, and uses its type for the extension', async () => {
    const env = install();
    const blob = new Blob(['x'], { type: 'image/webp' });
    await save(blob, 'picture');
    assert.equal(env.last().blob, blob);
    assert.equal(env.last().download, 'picture.webp');
  });

  it('gives an untyped Blob the type from the name, or from options', async () => {
    const env = install();
    await save(new Blob(['x']), 'doc.pdf');
    assert.equal(env.last().blob.type, 'application/pdf');
    await save(new Blob(['x'], { type: 'text/plain' }), 'doc', { type: 'text/markdown' });
    assert.equal(env.last().blob.type, 'text/markdown');
    assert.equal(env.last().download, 'doc.md');
  });

  it("uses a File's own name when no name is given", async () => {
    const env = install();
    await save(new File(['x'], 'photo.jpg', { type: 'image/jpeg' }));
    assert.equal(env.last().download, 'photo.jpg');
    await save(new File(['x'], 'photo.jpg', { type: 'image/jpeg' }), 'renamed.jpg');
    assert.equal(env.last().download, 'renamed.jpg');
  });

  it('cleans up the file name', async () => {
    const env = install();
    await save('x', 'my: report?');
    assert.equal(env.last().download, 'my_ report_.txt');
  });

  it('adds a byte order mark when asked', async () => {
    const env = install();
    await save('é', 'a.txt', { bom: true });
    assert.deepEqual(await bytes(env.last().blob), [0xef, 0xbb, 0xbf, 0xc3, 0xa9]);
    assert.equal(env.last().blob.type, 'text/plain;charset=utf-8');
    await save(new Blob(['x'], { type: 'text/csv' }), 'b.csv', { bom: true });
    assert.deepEqual(await bytes(env.last().blob), [0xef, 0xbb, 0xbf, 0x78]);
  });

  it('refuses undefined, functions and symbols', async () => {
    install();
    await assert.rejects(save(undefined), /cannot save undefined/);
    await assert.rejects(
      save(() => 1),
      /cannot save function/,
    );
    await assert.rejects(save(Symbol('x')), /cannot save symbol/);
  });
});

describe('save: canvases', () => {
  it('saves a <canvas> as PNG by default', async () => {
    const env = install();
    const { canvas, calls } = fakeCanvas();
    await save(canvas, 'drawing');
    assert.deepEqual(calls, [{ type: 'image/png', quality: undefined }]);
    assert.equal(env.last().download, 'drawing.png');
  });

  it('uses the type from the name or options, and the quality', async () => {
    const env = install();
    const { canvas, calls } = fakeCanvas();
    await save(canvas, 'photo.jpg', { quality: 0.8 });
    assert.deepEqual(calls.at(-1), { type: 'image/jpeg', quality: 0.8 });
    assert.equal(env.last().download, 'photo.jpg');
    await save(canvas, 'photo', { type: 'image/webp' });
    assert.equal(env.last().download, 'photo.webp');
    await save(canvas, 'notes.txt');
    assert.deepEqual(calls.at(-1), { type: 'image/png', quality: undefined });
  });

  it('saves an OffscreenCanvas', async () => {
    const env = install();
    const { canvas, calls } = fakeCanvas({ offscreen: true });
    await save(canvas, 'off.webp', { quality: 0.5, bom: false });
    assert.deepEqual(calls, [{ type: 'image/webp', quality: 0.5 }]);
    assert.equal(await env.last().blob.text(), 'pixels as image/webp');
  });

  it('rejects when the canvas gives no image', async () => {
    install();
    await assert.rejects(save(fakeCanvas({ empty: true }).canvas, 'x.png'), /empty canvas/);
    await assert.rejects(canvasToBlob(fakeCanvas({ empty: true }).canvas), /empty canvas/);
  });
});

describe('save: download link', () => {
  it('clicks a hidden link in the page, then removes it', async () => {
    const env = install();
    await save('x', 'a.txt');
    const click = env.last();
    assert.match(click.href, /^blob:/);
    assert.equal(click.rel, 'noopener');
    assert.equal(click.target, undefined);
    assert.equal(click.hidden, true);
    assert.equal(click.attached, true);
    assert.equal(env.body.length, 0);
  });

  it('revokes the object URL after 40 seconds, not at once', async (t) => {
    const env = install();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await save('x', 'a.txt');
    assert.deepEqual(env.revoked, []);
    t.mock.timers.tick(39_999);
    assert.deepEqual(env.revoked, []);
    t.mock.timers.tick(1);
    assert.deepEqual(env.revoked, [env.last().href]);
  });

  it('downloads in iOS Safari, which supports the download attribute', async () => {
    const env = install({ ua: IOS_SAFARI });
    assert.equal((await save('x', 'a.txt')).method, 'download');
    assert.equal(env.clicks.length, 1);
  });

  it('starts the download in the same task as the call (so it still counts as a user click)', () => {
    const env = install();
    save('x', 'a.txt');
    assert.equal(env.clicks.length, 1);
  });
});

describe('save: browsers that ignore downloads', () => {
  for (const [name, options] of [
    ['an iOS in-app browser', { ua: IOS_WEBVIEW }],
    ['Chrome on iOS', { ua: IOS_CHROME }],
    ['a browser without the download attribute', { download: false }],
  ]) {
    it(`opens the file in a new tab in ${name}`, async () => {
      const env = install(options);
      const result = await save('hi', 'a.txt');
      assert.deepEqual(result, { method: 'open', cancelled: false });
      assert.equal(env.clicks.length, 0);
      assert.equal(env.tabs.length, 1);
      assert.equal(env.tabs[0].location.href, 'data:text/plain;charset=utf-8;base64,aGk=');
    });
  }

  it('opens the tab before reading the file, while the click still counts', () => {
    const env = install({ ua: IOS_WEBVIEW });
    save('hi', 'a.txt');
    assert.equal(env.tabs.length, 1);
  });

  it('uses the current tab when pop-ups are blocked', async () => {
    install({ ua: IOS_WEBVIEW, popups: false });
    await save('hi', 'a.txt');
    assert.equal(globalThis.location.href, 'data:text/plain;charset=utf-8;base64,aGk=');
  });

  it('rejects if the file cannot be read', async () => {
    install({ download: false });
    const broken = new Blob(['x']);
    broken.arrayBuffer = () => Promise.reject(new Error('read failed'));
    await assert.rejects(save(broken, 'a.bin'), /read failed/);
  });
});

describe('save: "Save as" dialog', () => {
  it('writes the file through showSaveFilePicker with picker: true', async () => {
    const { picker, calls } = fakePicker();
    const env = install({ picker });
    assert.equal(supportsPicker(), true);
    const result = await save('a,b', 'table.csv', { picker: true });
    assert.deepEqual(result, { method: 'picker', cancelled: false });
    assert.deepEqual(calls[0], { suggestedName: 'table.csv', types: [{ accept: { 'text/csv': ['.csv'] } }] });
    assert.equal(await calls.file.chunks[0].text(), 'a,b');
    assert.equal(calls.file.closed, true);
    assert.equal(env.clicks.length, 0);
  });

  it('leaves out types when there is no extension or no usable type', async () => {
    const { picker, calls } = fakePicker();
    install({ picker });
    await save(new Blob(['x']), 'README', { picker: true });
    assert.deepEqual(calls[0], { suggestedName: 'README', types: undefined });
    await save(new Blob(['x'], { type: 'weird' }), 'a.bin', { picker: true });
    assert.equal(calls[1].types, undefined);
  });

  it('resolves cancelled: true when the user closes the dialog', async () => {
    const { picker } = fakePicker({ fail: 'AbortError' });
    const env = install({ picker });
    assert.deepEqual(await save('x', 'a.txt', { picker: true }), { method: 'picker', cancelled: true });
    assert.equal(env.clicks.length, 0);
  });

  it('downloads instead when the dialog fails for another reason', async () => {
    for (const fail of ['SecurityError', 'TypeError']) {
      const { picker } = fakePicker({ fail });
      const env = install({ picker });
      assert.deepEqual(await save('x', 'a.txt', { picker: true }), { method: 'download', cancelled: false });
      assert.equal(env.clicks.length, 1);
    }
  });

  it('downloads when the dialog is not available, or picker is not asked for', async () => {
    install();
    assert.equal(supportsPicker(), false);
    assert.equal((await save('x', 'a.txt', { picker: true })).method, 'download');
    const { picker, calls } = fakePicker();
    const env = install({ picker });
    assert.equal((await save('x', 'a.txt')).method, 'download');
    assert.equal(calls.length, 0);
    assert.equal(env.clicks.length, 1);
  });

  it('rejects when writing fails after the user picked a file', async () => {
    const picker = async () => ({ createWritable: async () => Promise.reject(new Error('disk full')) });
    install({ picker });
    await assert.rejects(save('x', 'a.txt', { picker: true }), /disk full/);
  });
});

describe('save: outside a browser', () => {
  it('rejects with a clear message when there is no document', async () => {
    await assert.rejects(save('x', 'a.txt'), /needs a browser/);
  });

  it('works when navigator is missing', async () => {
    const env = install();
    Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true });
    assert.equal((await save('x')).method, 'download');
    assert.equal(env.clicks.length, 1);
  });
});
