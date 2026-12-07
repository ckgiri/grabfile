<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ckgiri/grabfile/main/assets/logo-dark.svg">
  <img src="https://raw.githubusercontent.com/ckgiri/grabfile/main/assets/logo.svg" alt="grabfile logo" width="96" height="96">
</picture>

# grabfile

### Save files from the browser

Save a Blob, text, JSON, CSV, a canvas or a URL as a file, with the native "Save as" dialog where the browser has one.<br>
A typed, maintained replacement for `file-saver` and `downloadjs`, with drop-in versions of both.

[![npm version](https://img.shields.io/npm/v/grabfile?color=cb3837&logo=npm)](https://www.npmjs.com/package/grabfile)
[![CI](https://github.com/ckgiri/grabfile/actions/workflows/ci.yml/badge.svg)](https://github.com/ckgiri/grabfile/actions/workflows/ci.yml)
![Size](https://img.shields.io/badge/gzipped-1.7%20kB-brightgreen)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**Blob · text · JSON · CSV · canvas · URL** · **"Save as" dialog** · **safe file names** · **SSR-safe** · **TypeScript** · **0 dependencies**

[**Live demo**](https://ckgiri.github.io/grabfile/) · [Quick start](#-quick-start) · [API](#-api) · [Browsers](#-browser-support) · [Migrating](#-migrating-from-file-saver-or-downloadjs) · [Comparison](#%EF%B8%8F-comparison) · [FAQ](#-faq)

⭐ **Star this repo** if it helps &nbsp;·&nbsp; 💖 **[Sponsor](https://github.com/sponsors/ckgiri)**

</div>

---

## 🚀 Quick start

```sh
npm install grabfile
```

```js
import { save, saveCsv, saveCanvas } from 'grabfile';

button.addEventListener('click', async () => {
  await save('Hello, world', 'hello.txt'); // text
  await save({ hello: 'world' }, 'data.json'); // objects and arrays become JSON
  await save(blob, 'photo.png'); // Blob or File
  await saveCsv([{ name: 'Zoë', city: 'Zürich' }], 'people.csv'); // opens correctly in Excel
  await saveCanvas(canvas, 'drawing.png');
});
```

**Want the "Save as" dialog?** Ask for it. Browsers that have one (Chrome, Edge and Opera on desktop) show it; the others download as usual:

```js
const { method, cancelled } = await save(data, 'backup.json', { picker: true });
if (cancelled) console.log('The user closed the dialog.');
```

**No bundler?** One script tag puts everything on `window.grabfile`:

```html
<script src="https://cdn.jsdelivr.net/npm/grabfile@1"></script>
<script>
  grabfile.save('Hello', 'hello.txt');
</script>
```

Call grabfile from a click or key handler. Browsers only show the "Save as" dialog, and some only open tabs, in response to the user.

## 📚 API

### `save(data, filename?, options?)`

Saves anything as a file and returns a Promise of `{ method, cancelled }`.

| `data`                                 | Saved as                                                     |
| -------------------------------------- | ------------------------------------------------------------ |
| `Blob`, `File`                         | as it is (a `File` keeps its own name if you don't give one) |
| `string`                               | UTF-8 text                                                   |
| `ArrayBuffer`, typed array, `DataView` | bytes                                                        |
| `HTMLCanvasElement`, `OffscreenCanvas` | a PNG image, or the type from `options.type` or the name     |
| object, array, number, boolean, `null` | JSON, indented with 2 spaces                                 |

`undefined`, functions and symbols reject with a `TypeError`.

| Option    | Default | What it does                                                                                                |
| --------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| `type`    |         | MIME type. By default: the Blob's own type, then the file name's extension, then a type that fits the data. |
| `picker`  | `false` | Use the "Save as" dialog (`showSaveFilePicker`) where it exists. See [below](#the-save-as-dialog).          |
| `bom`     | `false` | Start the file with a UTF-8 byte order mark.                                                                |
| `quality` |         | 0 to 1, for canvases saved as JPEG or WebP.                                                                 |

The result's `method` says what happened:

- `'download'`: the file was handed to the browser as a download.
- `'picker'`: it was written through the "Save as" dialog. `cancelled` is `true` if the user closed the dialog instead.
- `'open'`: it was opened in a new tab, because this browser ignores downloads (see [iOS](#-faq)), or because `saveUrl` could not fetch it. The user saves it from there.

grabfile cannot tell whether the user later cancels a download in the browser's own download bar or dialog; it only knows it started one.

**File names** are cleaned up so they work on Windows, macOS and Linux: `< > : " / \ | ? *` and control characters become `_`, spaces and dots are trimmed from the ends, reserved Windows names (`CON`, `NUL`, `COM1`…) get a `_` in front, and long names are cut to 200 characters, keeping the extension. If the name has no extension, one is added from the type (`'report'` + JSON = `report.json`). No name at all gives `download` plus the extension.

### Helpers

```js
import { saveText, saveJson, saveCsv, toCsv, saveCanvas, saveUrl } from 'grabfile';
```

| Function                                                   | What it does                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `saveText(text, filename?, options?)`                      | Saves a string. The type comes from the extension (`notes.md` is `text/markdown`), else `text/plain`.  |
| `saveJson(value, filename?, { pretty, ...options })`       | Saves any value as JSON. `pretty`: `true` (2 spaces, the default), `false`, or a number of spaces.     |
| `saveCsv(rows, filename?, { bom, ...csv, ...options })`    | Saves rows as CSV. Adds a byte order mark by default so Excel reads UTF-8; `bom: false` leaves it out. |
| `toCsv(rows, csvOptions?)`                                 | The same CSV as a string, without saving.                                                              |
| `saveCanvas(canvas, filename?, type?, quality?, options?)` | Saves a `<canvas>` or `OffscreenCanvas` as an image. PNG by default.                                   |
| `saveUrl(url, filename?, { init, ...options })`            | Fetches a URL and saves it. `init` is passed to `fetch` (headers, credentials).                        |

**CSV.** Rows can be arrays, or objects; for objects the first line is a header with the keys in the order they first appear. Cells with the delimiter, quotes, line breaks, or spaces at either end are quoted, and quotes are doubled (RFC 4180). `null` and `undefined` become empty cells, dates become ISO strings.

| CSV option       | Default  | What it does                                                                                                                               |
| ---------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `delimiter`      | `','`    | Use `';'` for Excel in locales where the comma is the decimal separator.                                                                   |
| `eol`            | `'\r\n'` | Line ending.                                                                                                                               |
| `columns`        |          | Column order (and header) for object rows.                                                                                                 |
| `header`         | `true`   | Write the header row for object rows.                                                                                                      |
| `escapeFormulas` | `false`  | Put `'` before cells starting with `=`, `+`, `-`, `@`, tab or CR, so spreadsheets don't run them as formulas. Turn on for text from users. |

**URLs.** The name defaults to the server's `Content-Disposition` file name (when CORS lets the page read that header), then the last part of the URL's path. HTTP errors (404, 500…) reject instead of saving the error page. If `fetch` itself fails, usually because the other server does not allow CORS, grabfile clicks a normal link to the URL in a new tab and resolves `{ method: 'open' }`. In our tests in Chromium, Firefox and WebKit that link still downloaded the file when the server sent `Content-Disposition: attachment`; without that header, the browser shows the file in the tab.

### Other exports

| Export                                  | What it does                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| `supportsPicker()`                      | `true` when the browser has `showSaveFilePicker`.                            |
| `sanitizeFilename(name, type?)`         | The file name cleanup described above.                                       |
| `extensionFor(type)`, `typeFor(name)`   | `extensionFor('image/jpeg')` is `'jpg'`; `typeFor('a.csv')` is `'text/csv'`. |
| `canvasToBlob(canvas, type?, quality?)` | A canvas as a Blob, for both canvas kinds.                                   |

All option and result types are exported for TypeScript: `SaveData`, `SaveOptions`, `SaveResult`, `CsvOptions`, `JsonOptions`, `UrlOptions`, `CsvRow`, `CanvasLike`.

### The "Save as" dialog

With `picker: true`, grabfile calls `showSaveFilePicker` with the suggested name and, when it knows them, the type and extension, so the dialog filters for the right kind of file. Then:

- The user picks a place: the file is written there. `{ method: 'picker', cancelled: false }`.
- The user closes the dialog: `{ method: 'picker', cancelled: true }`. Nothing is downloaded and nothing throws.
- The dialog can't be shown (no `showSaveFilePicker`, a cross-origin iframe, or too long since the click): grabfile downloads the file instead.

Browsers only allow the dialog shortly after a click (about 5 seconds in Chromium). `saveUrl` with `picker: true` fetches first, so a slow download can use up that time; it then falls back to a normal download.

## 🌐 Browser support

grabfile needs `Blob`, `URL.createObjectURL` and Promises: every browser from the last several years.

| Browser                                                            | `save` result | What happens                                                                                |
| ------------------------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------- |
| Chrome, Edge, Opera (desktop)                                      | `download`    | Downloads. With `picker: true`, the "Save as" dialog.                                       |
| Firefox                                                            | `download`    | Downloads. No "Save as" dialog API.                                                         |
| Safari on macOS                                                    | `download`    | Downloads. No "Save as" dialog API.                                                         |
| Safari on iOS and iPadOS 13+                                       | `download`    | Safari asks to download the file, then it's in the Files app.                               |
| Chrome on Android                                                  | `download`    | Downloads. No "Save as" dialog API on Android.                                              |
| Chrome on iOS                                                      | `open`        | The file opens in a new tab as a data URL; the user saves it with the share button.         |
| In-app browsers on iOS (Instagram, Facebook, apps using WKWebView) | `open`        | As above. What the app lets the user do with the tab depends on the app.                    |
| In-app browsers on Android                                         | `download`    | Many Android WebViews ignore downloads, and grabfile can't detect that. Nothing may happen. |

**What we test.** Every release runs the unit tests in Node 20, 22 and 24 against a fake browser, and real downloads in Chromium, Firefox and WebKit (desktop builds, through Playwright): text, bytes, JSON, CSV with the BOM, real canvas PNG and JPEG output, `saveUrl` with and without CORS, the compat functions, and the "Save as" fallback. The mobile and in-app rows come from the browsers' documentation and from file-saver's long-standing detection, which grabfile follows (WebKit without `Safari/` in the User-Agent, and `CriOS`); they are not tested on real devices yet. If a browser behaves differently, please [tell us](https://github.com/ckgiri/grabfile/issues/new?template=browser.yml); the [live demo](https://ckgiri.github.io/grabfile/) shows your User-Agent and each result.

**Server-side rendering.** Importing grabfile on the server is safe: nothing touches `window` or `document` until you save. Calling `save` on the server rejects with `grabfile: saving files needs a browser`.

## 🔁 Migrating from file-saver or downloadjs

`grabfile/compat` has drop-in versions of both. Change the import and you're done:

```diff
- import { saveAs } from 'file-saver';
+ import { saveAs } from 'grabfile/compat';

- import download from 'downloadjs';
+ import { download } from 'grabfile/compat';
```

| Before                                             | `grabfile/compat`                                        | Or the grabfile way                   |
| -------------------------------------------------- | -------------------------------------------------------- | ------------------------------------- |
| `saveAs(blob, 'a.png')`                            | same                                                     | `save(blob, 'a.png')`                 |
| `saveAs(file)` (uses `file.name`)                  | same                                                     | `save(file)`                          |
| `saveAs(blob, 'a.csv', { autoBom: true })`         | same: BOM only for UTF-8 text/XML types, like file-saver | `save(blob, 'a.csv', { bom: true })`  |
| `saveAs('https://…/a.pdf', 'a.pdf')`               | same (fetch, or a link if CORS blocks it)                | `saveUrl('https://…/a.pdf', 'a.pdf')` |
| `saveAs(canvasBlob, 'a.png')` with `canvas.toBlob` | same                                                     | `saveCanvas(canvas, 'a.png')`         |
| `download('text', 'a.txt', 'text/plain')`          | same                                                     | `save('text', 'a.txt')`               |
| `download(blob, 'a.bin')`                          | same                                                     | `save(blob, 'a.bin')`                 |
| `download('data:image/png;base64,…', 'a.png')`     | same (decoded locally, no network)                       | `saveUrl(dataUrl, 'a.png')`           |
| `download('/files/a.zip')` (one argument = URL)    | same                                                     | `saveUrl('/files/a.zip')`             |

Differences to know about:

- Both return a Promise of `{ method, cancelled }` instead of `undefined` (file-saver) or `true` (downloadjs). Code that ignores the return value keeps working.
- File names are cleaned up, and an extension is added from the type when the name has none (`saveAs(jsonBlob, 'data')` saves `data.json`).
- The object URL is revoked after 40 seconds, as file-saver 2 does.
- Old Internet Explorer and legacy Edge (`navigator.msSaveOrOpenBlob`) are not supported.
- downloadjs's `download.bind(true, mime, name)` callback trick is not supported.
- The classic script build puts `saveAs` and `download` on `window.grabfile`, not on `window` itself. For old code that calls a global `saveAs`, add `window.saveAs = grabfile.saveAs`.

## ⚖️ Comparison

|                                          | grabfile                                 | file-saver                | downloadjs            |
| ---------------------------------------- | ---------------------------------------- | ------------------------- | --------------------- |
| Latest release                           | 1.0.0 (2026)                             | 2.0.5 (Nov 2020)          | 1.4.7 (Jan 2017)      |
| TypeScript types                         | included                                 | `@types/file-saver`       | `@types/downloadjs`   |
| Module format                            | ESM + script tag                         | UMD                       | UMD                   |
| Returns a Promise / tells you the result | ✅ `{ method, cancelled }`               | ❌                        | ❌                    |
| Native "Save as" dialog                  | ✅ `picker: true`                        | ❌                        | ❌                    |
| Text, JSON, CSV, canvas helpers          | ✅                                       | ❌ (make a Blob yourself) | text only             |
| Safe file names, extension from type     | ✅                                       | ❌                        | ❌                    |
| BOM for Excel                            | ✅ (`bom`, on by default for CSV)        | ✅ `autoBom`              | ❌                    |
| URL download with CORS fallback          | ✅ `saveUrl`                             | ✅                        | ✅ (XHR, no fallback) |
| iOS WebView / Chrome on iOS fallback     | ✅ (opens a tab)                         | ✅                        | old Safari only       |
| Size (min + gzip)                        | 1.7 kB for `save`, 2.4 kB for everything | –                         | –                     |
| Dependencies                             | 0                                        | 0                         | 0                     |

file-saver and downloadjs worked well for years and grabfile copies their good ideas. They are not updated any more, which is the reason grabfile exists.

## ❓ FAQ

<details>
<summary><b>Why not just use <code>&lt;a download&gt;</code>?</b></summary>

That is what grabfile does underneath, for most browsers. The details are what take the time:

- Turning a string, object, canvas or bytes into a Blob with the right type and UTF-8 charset.
- Revoking the object URL, but not too early: revoking it right after `click()` has broken downloads in some browsers, so grabfile waits 40 seconds.
- Adding the link to the page before clicking it, which some older Firefox versions needed.
- Making a file name that Windows will accept, with the right extension.
- Browsers that ignore `download` (iOS WebViews, Chrome on iOS) and need another route.
- The "Save as" dialog where it exists, and telling cancel apart from errors.
- Cross-origin URLs, where `download` is ignored and the browser navigates instead.

</details>

<details>
<summary><b>What happens on iPhone and iPad?</b></summary>

Safari on iOS 13 and later supports downloads: it asks the user, then saves to the Files app. grabfile uses a normal download there.

Chrome on iOS and in-app browsers (Instagram, Facebook, and other apps that use a WebView) ignore downloads of in-page files. There, grabfile opens the file in a new tab as a `data:` URL and resolves `{ method: 'open' }`; the user saves it with the share button. Because a `data:` URL holds the whole file, very large files may not open. If the app blocks pop-ups, the current tab is used.

These paths follow file-saver's detection and have not been tested on real devices yet. If you can test them, please [report what happens](https://github.com/ckgiri/grabfile/issues/new?template=browser.yml).

</details>

<details>
<summary><b>How large a file can I save?</b></summary>

The file must fit in memory as a Blob first, so the limit is the device's memory and the browser's Blob limits (often several hundred MB to a few GB on desktop, much less on phones). grabfile adds no copy of its own for Blobs and bytes; strings and objects are turned into one Blob.

For files bigger than memory, write to a file handle in chunks with `showSaveFilePicker` and a stream, or use a service-worker streaming library. grabfile does not stream.

</details>

<details>
<summary><b>Why does my CSV look wrong in Excel?</b></summary>

Excel assumes the old local code page unless a UTF-8 file starts with a byte order mark. `saveCsv` adds one by default. If columns are still not split, your Excel uses `;` as the list separator (common where the decimal separator is a comma): pass `{ delimiter: ';' }`.

</details>

<details>
<summary><b>Can I know whether the user actually saved the file?</b></summary>

Only with the "Save as" dialog: `picker: true` resolves after the file is written, or with `cancelled: true`. For normal downloads the browser doesn't tell the page whether the user kept or cancelled the download.

</details>

<details>
<summary><b>Does it work in a Web Worker?</b></summary>

No: saving needs `document` to click a link, and the dialog needs a window. Make the Blob in the worker (for example with `OffscreenCanvas.convertToBlob`), send it to the page and call `save` there.

</details>

<details>
<summary><b>Content Security Policy?</b></summary>

grabfile has no inline code and no `eval`. Downloads use `blob:` URLs, the iOS fallback opens a `data:` URL, and `saveUrl` uses `fetch`, so its URL must be allowed by `connect-src`. `download()` in `grabfile/compat` decodes `data:` URLs itself, without `fetch`.

</details>

## 🤝 Contributing

Bug reports, browser reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## 💖 Sponsors

grabfile is free and MIT-licensed. If it saves you time, please consider [sponsoring](https://github.com/sponsors/ckgiri).

## 📄 License

[MIT](LICENSE)
