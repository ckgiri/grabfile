import { essence, extensionOf, sanitizeFilename, typeFor } from './filename.js';

/** A canvas: `HTMLCanvasElement` or `OffscreenCanvas`. */
export type CanvasLike =
  | { toBlob(callback: (blob: Blob | null) => void, type?: string, quality?: number): void }
  | { convertToBlob(options?: { type?: string; quality?: number }): Promise<Blob> };

/**
 * What `save` accepts. Strings are saved as text. Plain objects, arrays, numbers, booleans and `null` are saved as
 * JSON.
 */
export type SaveData = Blob | string | ArrayBuffer | ArrayBufferView | CanvasLike | object | number | boolean | null;

export interface SaveOptions {
  /** MIME type. By default it comes from the data (a Blob's type), then from the file name's extension. */
  type?: string;
  /**
   * Show the browser's "Save as" dialog (`showSaveFilePicker`) where it exists: Chrome, Edge and Opera on desktop.
   * Elsewhere the file is downloaded as usual. Default `false`.
   */
  picker?: boolean;
  /** Start the file with a UTF-8 byte order mark, so Excel and old editors read it as UTF-8. Default `false`. */
  bom?: boolean;
  /** Image quality from 0 to 1, for canvases saved as JPEG or WebP. */
  quality?: number;
}

/** How the file was saved. */
export interface SaveResult {
  /**
   * - `picker`: written through the "Save as" dialog.
   * - `download`: handed to the browser as a download.
   * - `open`: opened in a new tab, because this browser ignores downloads (iOS and macOS in-app browsers, Chrome on
   *   iOS), or because `saveUrl` could not fetch the file. The user saves it from there.
   */
  method: 'picker' | 'download' | 'open';
  /** `true` when the user closed the "Save as" dialog without saving. */
  cancelled: boolean;
}

type Picker = (options: {
  suggestedName: string;
  types?: { accept: Record<string, string[]> }[];
}) => Promise<{ createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }> }>;

/** How long object URLs stay valid after the download starts. Revoking at once breaks downloads in some browsers. */
export const REVOKE_AFTER = 40_000;

const g = globalThis as unknown as {
  showSaveFilePicker?: Picker;
  document?: Document;
  navigator?: { userAgent?: string };
  open?: (url: string, target: string) => { location: { href: string } } | null;
  location: { href: string };
};

const result = (method: SaveResult['method'], cancelled = false): SaveResult => ({ method, cancelled });

/** `true` when the browser can show a "Save as" dialog (`picker: true` will use it). */
export const supportsPicker = (): boolean => typeof g.showSaveFilePicker == 'function';

const isBlob = (data: unknown): data is Blob => typeof Blob != 'undefined' && data instanceof Blob;

/** Turns a canvas (`<canvas>` or `OffscreenCanvas`) into a Blob. */
export function canvasToBlob(canvas: CanvasLike, type = 'image/png', quality?: number): Promise<Blob> {
  return 'convertToBlob' in canvas
    ? canvas.convertToBlob({ type, quality })
    : new Promise((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('grabfile: empty canvas'))), type, quality),
      );
}

/** Turns any supported data into a Blob. Synchronous except for canvases, so downloads stay inside the click. */
function toBlob(data: SaveData, name: string, options: SaveOptions): Blob | Promise<Blob> {
  const named = typeFor(name);
  const bom = (blob: Blob) => (options.bom ? new Blob([String.fromCharCode(0xfeff), blob], { type: blob.type }) : blob);
  let { type } = options;
  if (data && typeof data == 'object' && ('toBlob' in data || 'convertToBlob' in data)) {
    return canvasToBlob(data, type || (/^image\//.test(named) ? named : undefined), options.quality).then(bom);
  }
  if (isBlob(data)) {
    type = type || data.type || named;
    return bom(type == data.type ? data : new Blob([data], { type }));
  }
  if (data === undefined || typeof data == 'function' || typeof data == 'symbol') {
    throw new TypeError('grabfile: cannot save ' + typeof data);
  }
  const bytes = data instanceof ArrayBuffer || ArrayBuffer.isView(data);
  const text = typeof data == 'string';
  type = type || named || (text ? 'text/plain' : bytes ? 'application/octet-stream' : 'application/json');
  // Text from strings is always UTF-8; say so, so browsers and editors don't guess.
  if (!bytes && /^text\/|[/+](json|xml)$/.test(essence(type)) && !/charset=/i.test(type)) type += ';charset=utf-8';
  return bom(new Blob([bytes || text ? (data as BlobPart) : JSON.stringify(data, null, 2)], { type }));
}

/** Writes the file through the "Save as" dialog. Returns `undefined` when the dialog cannot be used. */
async function viaPicker(blob: Blob, name: string): Promise<SaveResult | undefined> {
  const ext = extensionOf(name);
  const type = essence(blob.type);
  let handle;
  try {
    handle = await g.showSaveFilePicker!({
      suggestedName: name,
      // Lets the dialog suggest the right extension and file type.
      types: ext && /^[\w.+-]+\/[\w.+-]+$/.test(type) ? [{ accept: { [type]: ['.' + ext] } }] : undefined,
    });
  } catch (error) {
    if ((error as Error | null)?.name == 'AbortError') return result('picker', true);
    // No user activation any more, a cross-origin frame, a type the dialog rejects…: download instead.
    return;
  }
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return result('picker');
}

/** Opens the file in a new tab (or this one, if pop-ups are blocked) as a data URL. */
function openFile(blob: Blob): Promise<SaveResult> {
  // Open the tab now, while the click that started this still counts as user activation.
  const tab = g.open?.('', '_blank');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      (tab || g).location.href = reader.result as string;
      resolve(result('open'));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Clicks a temporary link. */
export function clickLink(href: string, name?: string, newTab?: boolean): void {
  const a = g.document!.createElement('a');
  a.href = href;
  if (name != null) a.download = name;
  a.rel = 'noopener';
  if (newTab) a.target = '_blank';
  a.style.display = 'none';
  g.document!.body.appendChild(a);
  a.click();
  a.remove();
}

/** Saves a Blob under a name that is already safe. */
export async function saveBlob(blob: Blob, name: string, picker?: boolean): Promise<SaveResult> {
  if (!g.document) throw new Error('grabfile: saving files needs a browser');
  if (picker && supportsPicker()) {
    const saved = await viaPicker(blob, name);
    if (saved) return saved;
  }
  const ua = g.navigator?.userAgent || '';
  // iOS and macOS WebViews (in-app browsers) say AppleWebKit but not Safari; they, and Chrome on iOS, ignore
  // <a download> with blob URLs. Same for very old browsers without the download attribute.
  if (
    !('download' in g.document.createElement('a')) ||
    /CriOS\//.test(ua) ||
    (/AppleWebKit/.test(ua) && /Mobile\/|Macintosh/.test(ua) && !/Safari\//.test(ua))
  ) {
    return openFile(blob);
  }
  const url = URL.createObjectURL(blob);
  clickLink(url, name);
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER);
  return result('download');
}

/**
 * Saves data as a file.
 *
 * ```js
 * await save(blob, 'photo.png');
 * await save('Hello', 'hello.txt');
 * await save({ hello: 'world' }, 'data.json');
 * const { cancelled } = await save(bytes, 'backup.bin', { picker: true });
 * ```
 *
 * Call it from a click or key handler: browsers only show the "Save as" dialog, and some only allow downloads, in
 * response to the user.
 */
export async function save(data: SaveData, filename?: string, options: SaveOptions = {}): Promise<SaveResult> {
  const name = filename ?? ((isBlob(data) && (data as File).name) || '');
  const made = toBlob(data, name, options);
  // Only canvases wait here; everything else reaches the download in the same task as the click.
  const blob = made instanceof Promise ? await made : made;
  return saveBlob(blob, sanitizeFilename(name, blob.type), options.picker);
}
