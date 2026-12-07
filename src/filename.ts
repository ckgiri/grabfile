// Extensions and MIME types for common files: "extension type", comma-separated. The first extension listed for a type
// is the one added to names without one. Kept as one string because it is smaller than an object once minified.
const TABLE =
  'txt text/plain,csv text/csv,html text/html,css text/css,js text/javascript,md text/markdown,xml application/xml,' +
  'xml text/xml,json application/json,pdf application/pdf,zip application/zip,' +
  'xlsx application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,png image/png,jpg image/jpeg,' +
  'jpeg image/jpeg,webp image/webp,gif image/gif,avif image/avif,svg image/svg+xml,mp3 audio/mpeg,mp4 video/mp4,' +
  'webm video/webm';

let pairs: string[][] | undefined;
const table = () => (pairs ||= TABLE.split(',').map((pair) => pair.split(' ')));

/** The MIME type without parameters, in lower case: `'text/csv;charset=utf-8'` becomes `'text/csv'`. */
export const essence = (type: string): string => type.split(';')[0]!.trim().toLowerCase();

/** The extension for a MIME type, without the dot, or `''` if it is not known: `extensionFor('image/jpeg')` is `'jpg'`. */
export const extensionFor = (type: string): string => table().find((pair) => pair[1] === essence(type))?.[0] ?? '';

/** The extension of a file name, lower case, without the dot, or `''`. */
export const extensionOf = (name: string): string => /\.([a-z0-9]{1,10})$/i.exec(name)?.[1]!.toLowerCase() ?? '';

/** The MIME type for a file name's extension, or `''` if it is not known: `typeFor('a.csv')` is `'text/csv'`. */
export const typeFor = (name: string): string => table().find((pair) => pair[0] === extensionOf(name))?.[1] ?? '';

/**
 * Makes a file name safe on Windows, macOS and Linux: replaces `< > : " / \ | ? *` and control characters with `_`,
 * trims spaces and dots from the ends, avoids reserved Windows names (`CON`, `NUL`…) and keeps it to 200 characters.
 * Adds an extension for `type` when the name has none, and uses `download` when nothing is left.
 *
 * ```js
 * sanitizeFilename('Q3 report: final?');            // 'Q3 report_ final_'
 * sanitizeFilename('data', 'application/json');      // 'data.json'
 * ```
 */
export function sanitizeFilename(name?: string | null, type = ''): string {
  let safe = String(name ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, '_')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .replace(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i, '_$&');
  let ext = extensionOf(safe);
  if (!ext) {
    ext = extensionFor(type);
    safe = (safe || 'download') + (ext ? '.' + ext : '');
  }
  // Shorten long names, but keep the extension.
  return safe.length > 200 ? safe.slice(0, ext ? 199 - ext.length : 200).trim() + (ext && '.' + ext) : safe;
}
