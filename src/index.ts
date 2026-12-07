/**
 * grabfile: save files from the browser.
 *
 * ```js
 * import { save, saveCsv, saveCanvas } from 'grabfile';
 *
 * await save(blob, 'photo.png');                      // Blob, File, text, bytes, JSON or a canvas
 * await saveCsv([{ name: 'Zoë', city: 'Zürich' }], 'people.csv');
 * const { cancelled } = await save(data, 'backup.json', { picker: true }); // native "Save as" where available
 * ```
 *
 * Safe to import during server-side rendering: nothing touches `window` or `document` until you save.
 */
export { save, supportsPicker, canvasToBlob } from './save.js';
export type { SaveData, SaveOptions, SaveResult, CanvasLike } from './save.js';
export { saveText, saveJson, saveCsv, toCsv, saveCanvas, saveUrl } from './helpers.js';
export type { JsonOptions, CsvOptions, CsvRow, UrlOptions } from './helpers.js';
export { sanitizeFilename, extensionFor, typeFor } from './filename.js';
