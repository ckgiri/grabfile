/**
 * Drop-in replacements for file-saver's `saveAs` and downloadjs's `download`, so moving to grabfile is a one-line
 * import change:
 *
 * ```js
 * import { saveAs } from 'grabfile/compat';     // was: import { saveAs } from 'file-saver';
 * import { download } from 'grabfile/compat';   // was: import download from 'downloadjs';
 * ```
 *
 * Both return a Promise of the save result instead of `undefined` / `true`. Code that ignores the return value keeps
 * working.
 */
import { saveUrl } from './helpers.js';
import { save } from './save.js';
import type { SaveData, SaveResult } from './save.js';

export interface FileSaverOptions {
  /** Add a byte order mark to text types that say `charset=utf-8`, like file-saver does. Default `false`. */
  autoBom?: boolean;
}

// file-saver's own test for types that get a byte order mark with autoBom.
const AUTO_BOM = /^\s*(?:text\/\S*|application\/xml|\S*\/\S*\+xml)\s*;.*charset\s*=\s*utf-8/i;

/**
 * file-saver's `saveAs(blob, name, options)`. A string is a URL to download, as in file-saver. The third argument may
 * be `{ autoBom: true }`, or the old boolean form, where `true` means "no BOM".
 */
export function saveAs(
  data: Blob | string,
  filename?: string,
  options?: FileSaverOptions | boolean,
): Promise<SaveResult> {
  if (typeof data === 'string') return saveUrl(data, filename);
  const autoBom = typeof options === 'object' ? !!options.autoBom : options === false;
  const bom = autoBom && AUTO_BOM.test(data.type);
  return save(data, filename, { bom });
}

/** Decodes a `data:` URL without the network, so it works under any Content Security Policy. */
function dataUrlToBlob(url: string): Blob {
  const comma = url.indexOf(',');
  const meta = url.slice(5, comma);
  const body = url.slice(comma + 1);
  const type = meta.replace(/;base64$/i, '') || 'text/plain;charset=US-ASCII';
  if (!/;base64$/i.test(meta)) return new Blob([decodeURIComponent(body)], { type });
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

/**
 * downloadjs's `download(data, filename, mimeType)`.
 *
 * - `download(url)` with one argument downloads the URL, like downloadjs.
 * - A `data:` URL is decoded and saved.
 * - Anything else (text, Blob, bytes) is saved with the given name and type.
 */
export function download(data: SaveData, filename?: string, mimeType?: string): Promise<SaveResult> {
  if (typeof data === 'string') {
    if (/^data:[^,]*,/i.test(data)) {
      const blob = dataUrlToBlob(data);
      return save(mimeType ? new Blob([blob], { type: mimeType }) : blob, filename);
    }
    if (filename === undefined && mimeType === undefined && /^\S+$/.test(data) && data.length < 2048) {
      return saveUrl(data);
    }
  }
  return save(data, filename, mimeType ? { type: mimeType } : {});
}
