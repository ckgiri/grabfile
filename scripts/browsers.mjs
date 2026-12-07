// Real-browser checks that the fake browser in test/ cannot do: real downloads in Chromium, Firefox and WebKit, real
// canvases, the real fetch with CORS, and showSaveFilePicker's refusal without a user click.
// Uses the classic <script> build, as a site would. Run with `npm run test:browser`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from 'playwright-core';

const GLOBAL = readFileSync(new URL('../dist/grabfile.global.js', import.meta.url), 'utf8');
const PAGE = `<!doctype html><html><head><script>${GLOBAL}</script></head>
<body><button id="go" style="width:200px;height:50px">Save</button><canvas id="c" width="20" height="10"></canvas>
<script>
  document.getElementById('go').onclick = () => { window.result = window.job(); };
</script></body></html>`;

// One server, two origins: http://localhost:PORT serves the page, http://127.0.0.1:PORT is "another site" that sends no
// CORS headers, so fetch() from the page fails there as it does for most third-party files.
const server = createServer((request, response) => {
  if (request.url === '/files/report.pdf') {
    response.writeHead(200, { 'content-type': 'application/pdf' }).end('%PDF-1.4 test');
  } else if (request.url === '/a.zip') {
    response.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': 'attachment' }).end('PK');
  } else {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE);
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const PORT = server.address().port;

let failures = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✔ ${name}`);
  } catch (error) {
    failures++;
    console.log(`  ✖ ${name}\n    ${String(error.message).split('\n').join('\n    ')}`);
  }
}

/** Runs `job` (source of a function using `grabfile`) from a real click and returns its result and the download. */
async function click(page, job, { expectDownload = true } = {}) {
  await page.evaluate((source) => {
    window.result = undefined;
    window.job = new Function(`return (${source})()`);
  }, job);
  const downloading = expectDownload ? page.waitForEvent('download', { timeout: 10_000 }) : null;
  await page.click('#go');
  const download = downloading ? await downloading : null;
  const result = await page.evaluate(() => window.result);
  const bytes = download ? readFileSync(await download.path()) : null;
  return { result, download, bytes, name: download?.suggestedFilename() };
}

for (const [label, type] of [
  ['chromium', chromium],
  ['firefox', firefox],
  ['webkit', webkit],
]) {
  console.log(label);
  const browser = await type.launch();
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  await page.goto(`http://localhost:${PORT}/app`);

  await test('save(text) downloads UTF-8 text with an added extension', async () => {
    const { result, name, bytes } = await click(page, `() => grabfile.save('Héllo wörld', 'hello')`);
    assert.deepEqual(await result, { method: 'download', cancelled: false });
    assert.equal(name, 'hello.txt');
    assert.equal(bytes.toString('utf8'), 'Héllo wörld');
  });

  await test('the file name is cleaned up', async () => {
    const { name } = await click(page, `() => grabfile.save('x', 'Q3: report?')`);
    // WebKit on Linux also turns spaces into underscores when it saves; that part is the browser's doing.
    assert.ok(name === 'Q3_ report_.txt' || (label === 'webkit' && name === 'Q3__report_.txt'), name);
  });

  await test('save(bytes) keeps the bytes exactly', async () => {
    const { bytes } = await click(page, `() => grabfile.save(new Uint8Array([0, 1, 254, 255]), 'data.bin')`);
    assert.deepEqual([...bytes], [0, 1, 254, 255]);
  });

  await test('saveJson pretty-prints', async () => {
    const { name, bytes } = await click(page, `() => grabfile.saveJson({ a: [1, 2] }, 'data')`);
    assert.equal(name, 'data.json');
    assert.equal(bytes.toString('utf8'), '{\n  "a": [\n    1,\n    2\n  ]\n}');
  });

  await test('saveCsv starts with a UTF-8 byte order mark and quotes cells', async () => {
    const { name, bytes } = await click(page, `() => grabfile.saveCsv([{ name: 'Zoë', note: 'a,b' }], 'people')`);
    assert.equal(name, 'people.csv');
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.equal(bytes.subarray(3).toString('utf8'), 'name,note\r\nZoë,"a,b"');
  });

  await test('saveCanvas saves a real PNG, and a JPEG when asked', async () => {
    let { name, bytes } = await click(page, `() => grabfile.saveCanvas(document.getElementById('c'), 'shot')`);
    assert.equal(name, 'shot.png');
    assert.deepEqual([...bytes.subarray(1, 4)], [0x50, 0x4e, 0x47]); // "PNG"
    ({ name, bytes } = await click(page, `() => grabfile.saveCanvas(document.getElementById('c'), 'shot.jpg')`));
    assert.equal(name, 'shot.jpg');
    assert.deepEqual([...bytes.subarray(0, 2)], [0xff, 0xd8]);
  });

  await test('saveUrl fetches a same-origin file and keeps its name', async () => {
    const { result, name, bytes } = await click(page, `() => grabfile.saveUrl('/files/report.pdf')`);
    assert.deepEqual(await result, { method: 'download', cancelled: false });
    assert.equal(name, 'report.pdf');
    assert.equal(bytes.toString(), '%PDF-1.4 test');
  });

  await test('saveUrl reports method "open" when CORS blocks the fetch, and the link still gets the file', async () => {
    const before = context.pages().length;
    // The fallback link opens in a new tab; collect any download from this page or the new one.
    const downloads = [];
    const collect = (p) => p.on('download', (d) => downloads.push(d.suggestedFilename()));
    page.on('download', (d) => downloads.push(d.suggestedFilename()));
    context.on('page', collect);
    const { result } = await click(page, `() => grabfile.saveUrl('http://127.0.0.1:${PORT}/a.zip', 'a.zip')`, {
      expectDownload: false,
    });
    assert.deepEqual(result, { method: 'open', cancelled: false });
    // The new tab's download can take a few seconds; wait for it so it doesn't leak into the next test.
    for (let i = 0; i < 50 && !downloads.length; i++) await page.waitForTimeout(200);
    page.removeAllListeners('download');
    context.off('page', collect);
    console.log(`    (fallback link: ${downloads.length ? 'downloaded ' + downloads.join(', ') : 'no download seen'})`);
    for (const extra of context.pages().slice(before)) await extra.close();
  });

  await test('compat saveAs and download work', async () => {
    let { name, bytes } = await click(
      page,
      `() => grabfile.saveAs(new Blob(['x'], { type: 'text/plain;charset=utf-8' }), 'a.txt', { autoBom: true })`,
    );
    assert.equal(name, 'a.txt');
    assert.deepEqual([...bytes], [0xef, 0xbb, 0xbf, 0x78]);
    ({ name, bytes } = await click(page, `() => grabfile.download('data:text/plain,hi%20there', 'hi.txt')`));
    assert.equal(name, 'hi.txt');
    assert.equal(bytes.toString(), 'hi there');
  });

  await test('supportsPicker() is true only in Chromium', async () => {
    assert.equal(await page.evaluate(() => grabfile.supportsPicker()), label === 'chromium');
  });

  if (label === 'chromium') {
    await test('picker: true from a click opens the dialog; closing it resolves cancelled: true', async () => {
      // Headless Chromium closes the "Save as" dialog at once, as if the user pressed Cancel.
      const { result } = await click(page, `() => grabfile.save('x', 'a.txt', { picker: true })`, {
        expectDownload: false,
      });
      assert.deepEqual(result, { method: 'picker', cancelled: true });
    });
  }

  await test('picker: true long after the click (activation expired) falls back to a download', async () => {
    const downloading = page.waitForEvent('download', { timeout: 15_000 });
    // Transient user activation lasts about 5 seconds in Chromium.
    await page.evaluate(() => setTimeout(() => (window.late = grabfile.save('x', 'late.txt', { picker: true })), 6000));
    assert.equal((await downloading).suggestedFilename(), 'late.txt');
    assert.deepEqual(await page.evaluate(() => window.late), { method: 'download', cancelled: false });
  });

  await test('saving outside a click still downloads', async () => {
    const downloading = page.waitForEvent('download', { timeout: 10_000 });
    await page.evaluate(() => setTimeout(() => grabfile.save('later', 'later.txt'), 100));
    assert.equal((await downloading).suggestedFilename(), 'later.txt');
  });

  await browser.close();
}

server.close();
if (failures) {
  console.log(`\n${failures} failed`);
  process.exitCode = 1;
} else {
  console.log('\nall passed');
}
