# Security

grabfile has no dependencies and makes no network requests of its own. `saveUrl` (and `saveAs` / `download` in `grabfile/compat` when given a URL) fetches only the URL you pass.

## What grabfile does and does not promise

- It saves the data you give it. It does not scan, sanitize or validate file contents.
- File names are cleaned so they are valid on common file systems; browsers apply their own rules on top.
- `saveCsv` does not escape spreadsheet formulas unless you pass `escapeFormulas: true`. Turn it on when cells contain text from users, to avoid CSV injection.
- When a browser ignores downloads, grabfile opens the file in a new tab as a `data:` URL. Don't save untrusted HTML or SVG with a `text/html` or `image/svg+xml` type if it could reach that path; save it as `text/plain` or `application/octet-stream` instead.

## Reporting a vulnerability

Please report security problems privately through [GitHub's private vulnerability reporting](https://github.com/ckgiri/grabfile/security/advisories/new), not in a public issue. You will get a reply within a few days.

## Supported versions

| Version | Supported |
| ------- | --------- |
| 1.x     | ✅        |
