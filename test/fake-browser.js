// A tiny fake browser: just enough of document, <a>, URL.createObjectURL, window.open, FileReader and
// showSaveFilePicker to check what grabfile does. Real-browser checks live in scripts/browsers.mjs.

export const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const IOS_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
export const IOS_WEBVIEW =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0';
export const IOS_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';

const originals = {
  createObjectURL: URL.createObjectURL,
  revokeObjectURL: URL.revokeObjectURL,
  navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
  fetch: globalThis.fetch,
  setTimeout: globalThis.setTimeout,
};

/**
 * Installs the fake browser on globalThis.
 *
 * @param {object} [options]
 * @param {string} [options.ua] User-Agent.
 * @param {boolean} [options.download] Whether <a> supports the download attribute.
 * @param {boolean} [options.popups] Whether window.open returns a window.
 * @param {Function} [options.picker] A fake showSaveFilePicker.
 */
export function install({ ua = CHROME, download = true, popups = true, picker } = {}) {
  const env = { clicks: [], revoked: [], blobs: new Map(), tabs: [], body: [] };
  let count = 0;

  class Anchor {
    constructor() {
      this.style = {};
      if (download) this.download = '';
    }
    click() {
      env.clicks.push({
        href: this.href,
        download: this.download,
        target: this.target,
        rel: this.rel,
        hidden: this.style.display === 'none',
        attached: env.body.includes(this),
        blob: env.blobs.get(this.href),
      });
    }
    remove() {
      env.body.splice(env.body.indexOf(this), 1);
    }
  }

  globalThis.document = { createElement: () => new Anchor(), body: { appendChild: (el) => env.body.push(el) } };
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: ua }, configurable: true, writable: true });
  globalThis.location = { href: 'https://example.com/app' };
  globalThis.open = () => {
    if (!popups) return null;
    const tab = { location: { href: 'about:blank' } };
    env.tabs.push(tab);
    return tab;
  };
  globalThis.FileReader = class {
    readAsDataURL(blob) {
      blob.arrayBuffer().then(
        (buffer) => {
          this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString('base64')}`;
          this.onload();
        },
        (error) => {
          this.error = error;
          this.onerror();
        },
      );
    }
  };
  URL.createObjectURL = (blob) => {
    const url = `blob:https://example.com/${++count}`;
    env.blobs.set(url, blob);
    return url;
  };
  URL.revokeObjectURL = (url) => env.revoked.push(url);
  if (picker) globalThis.showSaveFilePicker = picker;
  // grabfile revokes object URLs after 40 seconds; don't let that timer keep the test process alive.
  // Short timers (the fake canvas and fetch) must stay referenced: on Node 20 and 22 the process
  // would otherwise exit before they fire and cancel the test.
  globalThis.setTimeout = (fn, ms) => {
    const timer = originals.setTimeout(fn, ms);
    if (ms >= 1000) timer.unref();
    return timer;
  };

  /** The last saved Blob, from a click or the picker. */
  env.last = () => env.clicks.at(-1);
  return env;
}

/** Removes the fake browser. */
export function uninstall() {
  for (const key of ['document', 'location', 'open', 'FileReader', 'showSaveFilePicker'])
    Reflect.deleteProperty(globalThis, key);
  URL.createObjectURL = originals.createObjectURL;
  URL.revokeObjectURL = originals.revokeObjectURL;
  if (originals.navigator) Object.defineProperty(globalThis, 'navigator', originals.navigator);
  else delete globalThis.navigator;
  globalThis.fetch = originals.fetch;
  globalThis.setTimeout = originals.setTimeout;
}

/** A fake showSaveFilePicker that records what was written. */
export function fakePicker({ fail } = {}) {
  const calls = [];
  const picker = async (options) => {
    calls.push(options);
    if (fail) throw Object.assign(new Error(fail), { name: fail });
    const file = { options, chunks: [], closed: false };
    calls.file = file;
    return {
      createWritable: async () => ({
        write: async (data) => file.chunks.push(data),
        close: async () => (file.closed = true),
      }),
    };
  };
  return { picker, calls };
}

/** A fake <canvas> (toBlob) or OffscreenCanvas (convertToBlob). */
export function fakeCanvas({ offscreen = false, empty = false } = {}) {
  const calls = [];
  const make = (type = 'image/png', quality) => {
    calls.push({ type, quality });
    return empty ? null : new Blob([`pixels as ${type}`], { type });
  };
  const canvas = offscreen
    ? { convertToBlob: async ({ type, quality } = {}) => make(type, quality) }
    : { toBlob: (callback, type, quality) => setTimeout(() => callback(make(type, quality))) };
  return { canvas, calls };
}
