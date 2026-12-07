import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { saveCanvas, saveCsv, saveJson, saveText, saveUrl, toCsv } from '../dist/index.js';
import { fakeCanvas, fakePicker, install, uninstall } from './fake-browser.js';

afterEach(uninstall);

const bytes = async (blob) => [...new Uint8Array(await blob.arrayBuffer())];

describe('toCsv', () => {
  it('joins rows of arrays with commas and CRLF', () => {
    assert.equal(
      toCsv([
        ['name', 'city'],
        ['Ada', 'London'],
      ]),
      'name,city\r\nAda,London',
    );
  });

  it('quotes cells with commas, quotes, line breaks or spaces at the ends', () => {
    assert.equal(
      toCsv([['a,b', 'say "hi"', 'two\nlines', 'cr\r', ' padded', 'plain text']]),
      '"a,b","say ""hi""","two\nlines","cr\r"," padded",plain text',
    );
  });

  it('writes empty cells for null and undefined, ISO dates, and strings for the rest', () => {
    const date = new Date(Date.UTC(2026, 0, 2, 3, 4, 5));
    assert.equal(toCsv([[null, undefined, 0, false, 1.5, date, 10n]]), ',,0,false,1.5,2026-01-02T03:04:05.000Z,10');
  });

  it('turns objects into a header row and cells, with keys in the order they first appear', () => {
    assert.equal(
      toCsv([{ name: 'Ada', age: 36 }, { age: 41, name: 'Alan', city: 'Wilmslow' }, {}]),
      'name,age,city\r\nAda,36,\r\nAlan,41,Wilmslow\r\n,,',
    );
  });

  it('takes columns, header, delimiter and eol options', () => {
    const rows = [{ a: 1, b: 2, c: 'x;y' }];
    assert.equal(toCsv(rows, { columns: ['c', 'a'] }), 'c,a\r\nx;y,1');
    assert.equal(toCsv(rows, { header: false }), '1,2,x;y');
    assert.equal(toCsv(rows, { delimiter: ';', eol: '\n' }), 'a;b;c\n1;2;"x;y"');
    assert.equal(toCsv([[1, 2]], { delimiter: '\t' }), '1\t2');
  });

  it('can mix arrays and objects', () => {
    assert.equal(toCsv([['raw', 'row'], { k: 'v' }]), 'k\r\nraw,row\r\nv');
  });

  it('escapes formulas only when asked', () => {
    const rows = [['=SUM(A1)', '+1', '-2', '@cmd', '\tx', 'safe']];
    assert.equal(toCsv(rows), '=SUM(A1),+1,-2,@cmd,"\tx",safe');
    assert.equal(toCsv(rows, { escapeFormulas: true }), "'=SUM(A1),'+1,'-2,'@cmd,'\tx,safe");
  });

  it('returns an empty string for no rows', () => {
    assert.equal(toCsv([]), '');
  });
});

describe('saveCsv', () => {
  it('saves UTF-8 CSV with a byte order mark, for Excel', async () => {
    const env = install();
    await saveCsv([{ name: 'Zoë' }], 'people');
    const { blob, download } = env.last();
    assert.equal(download, 'people.csv');
    assert.equal(blob.type, 'text/csv;charset=utf-8');
    assert.deepEqual((await bytes(blob)).slice(0, 3), [0xef, 0xbb, 0xbf]);
    assert.equal(await blob.text(), 'name\r\nZoë'); // text() drops the BOM
  });

  it('leaves the byte order mark out with bom: false, and passes CSV options on', async () => {
    const env = install();
    await saveCsv([[1, 2]], 'a.csv', { bom: false, delimiter: ';' });
    assert.equal(await env.last().blob.text(), '1;2');
  });
});

describe('saveJson', () => {
  it('pretty-prints with 2 spaces by default', async () => {
    const env = install();
    await saveJson({ a: [1] }, 'data');
    assert.equal(env.last().download, 'data.json');
    assert.equal(env.last().blob.type, 'application/json;charset=utf-8');
    assert.equal(await env.last().blob.text(), '{\n  "a": [\n    1\n  ]\n}');
  });

  it('takes pretty: false or a number of spaces', async () => {
    const env = install();
    await saveJson({ a: 1 }, 'a', { pretty: false });
    assert.equal(await env.last().blob.text(), '{"a":1}');
    await saveJson({ a: 1 }, 'a', { pretty: 4 });
    assert.equal(await env.last().blob.text(), '{\n    "a": 1\n}');
    await saveJson('text', 'a');
    assert.equal(await env.last().blob.text(), '"text"');
  });

  it('throws for values JSON cannot represent', () => {
    install();
    assert.throws(() => saveJson(undefined, 'a'), /cannot save undefined as JSON/);
  });
});

describe('saveText', () => {
  it('saves text, with the type from the name', async () => {
    const env = install();
    await saveText('# Title', 'readme.md');
    assert.equal(env.last().blob.type, 'text/markdown;charset=utf-8');
    await saveText('plain');
    assert.equal(env.last().download, 'download.txt');
    await saveText(123, 'n.txt');
    assert.equal(await env.last().blob.text(), '123');
  });

  it('passes options such as picker on', async () => {
    const { picker, calls } = fakePicker();
    install({ picker });
    assert.equal((await saveText('x', 'a.txt', { picker: true })).method, 'picker');
    assert.equal(calls.length, 1);
  });
});

describe('saveCanvas', () => {
  it('saves a canvas with a type and quality', async () => {
    const env = install();
    const { canvas, calls } = fakeCanvas();
    await saveCanvas(canvas, 'shot', 'image/jpeg', 0.9);
    assert.deepEqual(calls, [{ type: 'image/jpeg', quality: 0.9 }]);
    assert.equal(env.last().download, 'shot.jpg');
  });

  it('defaults to PNG and takes options', async () => {
    const env = install();
    const { canvas, calls } = fakeCanvas();
    await saveCanvas(canvas);
    assert.equal(env.last().download, 'download.png');
    await saveCanvas(canvas, 'a', undefined, undefined, { type: 'image/webp', quality: 0.3 });
    assert.deepEqual(calls.at(-1), { type: 'image/webp', quality: 0.3 });
  });
});

describe('saveUrl', () => {
  const respond =
    (body, init = {}) =>
    async (url, options) => {
      respond.calls.push({ url, options });
      return new Response(body, init);
    };
  respond.calls = [];

  it('fetches the URL and saves it under the last part of its path', async () => {
    const env = install();
    globalThis.fetch = respond('%PDF', { headers: { 'content-type': 'application/pdf' } });
    const result = await saveUrl('https://example.com/files/Q3%20report.pdf?v=2#page=1');
    assert.deepEqual(result, { method: 'download', cancelled: false });
    assert.equal(env.last().download, 'Q3 report.pdf');
    assert.equal(env.last().blob.type, 'application/pdf');
  });

  it('accepts URL objects and passes init to fetch', async () => {
    install();
    respond.calls = [];
    globalThis.fetch = respond('x');
    await saveUrl(new URL('https://example.com/a.txt'), 'b.txt', { init: { credentials: 'include' } });
    assert.deepEqual(respond.calls[0], { url: 'https://example.com/a.txt', options: { credentials: 'include' } });
  });

  it("prefers the server's Content-Disposition name, and the given name over both", async () => {
    const env = install();
    globalThis.fetch = respond('x', { headers: { 'content-disposition': 'attachment; filename="invoice 7.pdf"' } });
    await saveUrl('https://example.com/download?id=7');
    assert.equal(env.last().download, 'invoice 7.pdf');
    globalThis.fetch = respond('x', {
      headers: { 'content-disposition': "attachment; filename*=UTF-8''r%C3%A9sum%C3%A9.txt" },
    });
    await saveUrl('https://example.com/download');
    assert.equal(env.last().download, 'résumé.txt');
    globalThis.fetch = respond('x', { headers: { 'content-disposition': 'attachment; filename=100%.txt' } });
    await saveUrl('https://example.com/download');
    assert.equal(env.last().download, '100%.txt');
    await saveUrl('https://example.com/download', 'mine.txt');
    assert.equal(env.last().download, 'mine.txt');
  });

  it('does not use data: or blob: URLs as names', async () => {
    const env = install();
    globalThis.fetch = respond('x', { headers: { 'content-type': 'text/plain' } });
    await saveUrl('data:text/plain,x');
    assert.equal(env.last().download, 'download.txt');
    await saveUrl('blob:https://example.com/1234');
    assert.equal(env.last().download, 'download.txt');
  });

  it('rejects on HTTP errors instead of saving the error page', async () => {
    const env = install();
    globalThis.fetch = respond('missing', { status: 404, statusText: 'Not Found' });
    await assert.rejects(saveUrl('https://example.com/a.txt'), /answered 404 Not Found/);
    globalThis.fetch = respond('oops', { status: 500 });
    await assert.rejects(saveUrl('https://example.com/a.txt'), /answered 500$/);
    assert.equal(env.clicks.length, 0);
  });

  it('opens a download link in a new tab when the fetch fails (CORS), and says so', async () => {
    const env = install();
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    const result = await saveUrl('https://other.example/a.zip', 'a: b.zip');
    assert.deepEqual(result, { method: 'open', cancelled: false });
    assert.deepEqual(
      { ...env.last(), blob: undefined },
      {
        href: 'https://other.example/a.zip',
        download: 'a_ b.zip',
        target: '_blank',
        rel: 'noopener',
        hidden: true,
        attached: true,
        blob: undefined,
      },
    );
    await saveUrl('https://other.example/b.zip');
    assert.equal(env.last().download, '');
  });
});
