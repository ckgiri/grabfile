# Changelog

## 1.0.0 (2026-12-08)

First release.

- `save(data, filename?, options?)` for Blobs, Files, text, bytes (ArrayBuffer, typed arrays, DataView), canvases (`<canvas>`, `OffscreenCanvas`) and JSON values. Resolves `{ method: 'picker' | 'download' | 'open', cancelled }`.
- `picker: true` uses the native "Save as" dialog (`showSaveFilePicker`) where it exists, with the file type filled in; closing the dialog resolves `cancelled: true`; any other dialog error falls back to a download.
- Helpers: `saveText`, `saveJson` (pretty by default), `saveCsv` and `toCsv` (RFC 4180 quoting, BOM for Excel by default, optional formula escaping), `saveCanvas`, `saveUrl` (name from `Content-Disposition` or the URL; opens a link in a new tab when CORS blocks the fetch).
- File names are made safe for Windows, macOS and Linux, and get an extension from the MIME type when they have none.
- Object URLs are revoked after 40 seconds. Chrome on iOS and iOS/macOS WebViews, which ignore downloads, get the file in a new tab.
- `grabfile/compat`: drop-in `saveAs` (file-saver, including `autoBom`) and `download` (downloadjs).
- Classic script build (`grabfile.global.js`) on jsDelivr and unpkg.
- Safe to import during server-side rendering. About 1.7 kB minified and gzipped for `save`, 2.4 kB for everything. No dependencies.
- Tested in Node 20, 22 and 24 with a fake browser, and with real downloads in Chromium, Firefox and WebKit.
