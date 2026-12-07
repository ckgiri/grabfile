# Contributing to grabfile

Thanks for helping. Small, focused pull requests are the easiest to review.

## Good first contributions

- **A browser report.** Open the [live demo](https://ckgiri.github.io/grabfile/) in a browser or in-app browser, press each button, and [tell us what happened](https://github.com/ckgiri/grabfile/issues/new?template=browser.yml). Reports from iOS, Android and in-app browsers are the most useful, because CI can't test them.
- **A missing MIME type.** Add it to `TABLE` in [src/filename.ts](src/filename.ts), with a test in [test/filename.test.js](test/filename.test.js). Keep the table to common types: every entry adds bytes for everyone.
- **Docs and examples** for frameworks.

## Project layout

- `src/save.ts`: `save`, turning data into a Blob, the "Save as" dialog, the download link and the open-in-a-tab fallback.
- `src/helpers.ts`: `saveText`, `saveJson`, `saveCsv`, `toCsv`, `saveCanvas` and `saveUrl`.
- `src/filename.ts`: file name cleanup and the MIME table.
- `src/compat.ts`: the file-saver and downloadjs replacements.
- `src/global.ts`: the classic `<script>` build.

Nothing may touch `window`, `document` or `navigator` when a module is imported, so grabfile stays safe for server-side rendering.

## Setup

```sh
git clone https://github.com/ckgiri/grabfile.git
cd grabfile
npm install
npm test
```

Node 22 or newer is recommended for development. The tests also run on Node 20.

## Checks

`npm run check` runs what CI runs: lint, formatting, types, tests with coverage, the size limits and package checks. Run `npm run format` to fix formatting.

- Unit tests live in `test/` and run against the built `dist/`, in a small fake browser ([test/fake-browser.js](test/fake-browser.js)).
- `npm run test:browser` downloads real files in Chromium, Firefox and WebKit with Playwright. Install the browsers once with `npx playwright-core install chromium firefox webkit`.
- `npm run size` fails if the gzipped size grows past the limits in [scripts/size.mjs](scripts/size.mjs).
- After changing `src/`, run `npm run docs` to update the demo's copy of the script in `docs/`; a test checks it.

## Releasing

1. Update the version in `package.json` and add a section to `CHANGELOG.md`.
2. Commit, then push a tag such as `v1.0.1`. The release workflow publishes to npm and creates the GitHub release.
