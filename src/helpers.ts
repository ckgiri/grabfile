import { sanitizeFilename } from './filename.js';
import { clickLink, save } from './save.js';
import type { CanvasLike, SaveOptions, SaveResult } from './save.js';

/** Saves text. The type defaults to the file name's extension, then `text/plain`. Always UTF-8. */
export const saveText = (text: string, filename?: string, options?: SaveOptions): Promise<SaveResult> =>
  save(String(text), filename, options);

export interface JsonOptions extends SaveOptions {
  /** Indent with 2 spaces (`true`), this many spaces, or not at all (`false`). Default `true`. */
  pretty?: boolean | number;
}

/** Saves any value as JSON. */
export function saveJson(data: unknown, filename?: string, options: JsonOptions = {}): Promise<SaveResult> {
  const { pretty = true, ...rest } = options;
  const json = JSON.stringify(data, null, pretty === true ? 2 : pretty || undefined);
  if (json === undefined) throw new TypeError(`grabfile: cannot save ${typeof data} as JSON`);
  return save(json, filename, { type: 'application/json', ...rest });
}

export type CsvRow = readonly unknown[] | Readonly<Record<string, unknown>>;

export interface CsvOptions {
  /** Column separator. Default `','`. Use `';'` for Excel in locales where the comma is the decimal separator. */
  delimiter?: string;
  /** Line ending. Default `'\r\n'`, as RFC 4180 says. */
  eol?: string;
  /** Column order and header row for rows that are objects. Default: the keys in the order they first appear. */
  columns?: readonly string[];
  /** Write a header row for rows that are objects. Default `true`. */
  header?: boolean;
  /**
   * Put a `'` before cells that start with `=`, `+`, `-`, `@`, tab or carriage return, so spreadsheets show them as
   * text instead of running them as formulas ("CSV injection"). Turn on when cells contain text from users.
   * Default `false`.
   */
  escapeFormulas?: boolean;
}

const cell = (value: unknown, options: CsvOptions, delimiter: string): string => {
  let text = value == null ? '' : value instanceof Date ? value.toISOString() : String(value);
  if (options.escapeFormulas && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return text.includes(delimiter) || /["\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * Turns rows into CSV text. Rows can be arrays, or objects (then the first line is a header).
 *
 * ```js
 * toCsv([['name', 'city'], ['Ada', 'London']]);   // 'name,city\r\nAda,London'
 * toCsv([{ name: 'Ada', note: 'said "hi"' }]);     // 'name,note\r\nAda,"said ""hi"""'
 * ```
 */
export function toCsv(rows: readonly CsvRow[], options: CsvOptions = {}): string {
  const { delimiter = ',', eol = '\r\n', header = true } = options;
  const line = (values: readonly unknown[]) => values.map((v) => cell(v, options, delimiter)).join(delimiter);
  let columns = options.columns;
  if (!columns && rows.some((row) => !Array.isArray(row))) {
    const keys = new Set<string>();
    for (const row of rows) if (!Array.isArray(row)) for (const key of Object.keys(row)) keys.add(key);
    columns = [...keys];
  }
  const lines = rows.map((row) =>
    Array.isArray(row) ? line(row) : line(columns!.map((key) => (row as Record<string, unknown>)[key])),
  );
  if (columns && header) lines.unshift(line(columns));
  return lines.join(eol);
}

/**
 * Saves rows as a CSV file. Starts the file with a byte order mark by default, so Excel opens UTF-8 text (accents,
 * emoji, non-Latin scripts) correctly; pass `bom: false` to leave it out.
 */
export function saveCsv(
  rows: readonly CsvRow[],
  filename?: string,
  options: CsvOptions & SaveOptions = {},
): Promise<SaveResult> {
  return save(toCsv(rows, options), filename, { type: 'text/csv', bom: true, ...options });
}

/** Saves a canvas (`<canvas>` or `OffscreenCanvas`) as an image. `type` defaults to PNG. */
export function saveCanvas(
  canvas: CanvasLike,
  filename?: string,
  type?: string,
  quality?: number,
  options: SaveOptions = {},
): Promise<SaveResult> {
  return save(canvas, filename, { ...options, type: type || options.type, quality: quality ?? options.quality });
}

export interface UrlOptions extends SaveOptions {
  /** Passed to `fetch`: headers, credentials… */
  init?: RequestInit;
}

/** Decodes percent-encoding, or returns the text as it is if it is not valid. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Downloads a URL and saves it. The file name defaults to the server's `Content-Disposition` name, then the last part
 * of the URL.
 *
 * If the browser cannot fetch it (usually because the other server does not allow CORS), the URL is opened with a
 * download link in a new tab instead, and the result's `method` is `open`. HTTP errors (404, 500…) reject.
 */
export async function saveUrl(url: string | URL, filename?: string, options: UrlOptions = {}): Promise<SaveResult> {
  const href = String(url);
  const { init, ...rest } = options;
  let response: Response;
  try {
    response = await fetch(href, init);
  } catch {
    // CORS or the network. A link still works for same-origin and some cross-origin files.
    clickLink(href, filename === undefined ? '' : sanitizeFilename(filename), true);
    return { method: 'open', cancelled: false };
  }
  if (!response.ok) throw new Error(`grabfile: ${href} answered ${response.status} ${response.statusText}`.trim());
  const blob = await response.blob();
  // The server's name (if CORS lets us read Content-Disposition), else the end of the path: report.pdf for
  // https://example.com/files/report.pdf?v=2.
  const name =
    filename ??
    decode(
      /filename\*?=(?:utf-8'')?"?([^";]+)/i.exec(response.headers.get('content-disposition') || '')?.[1] ??
        (/^(data|blob):/i.test(href) ? '' : href.split(/[?#]/)[0]!.split('/').pop()!),
    );
  return save(blob, name, rest);
}
