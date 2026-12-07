// The classic <script> build: everything, including the file-saver and downloadjs replacements, on `window.grabfile`.
import * as grabfile from './index.js';
import { saveAs, download } from './compat.js';

(globalThis as unknown as { grabfile: unknown }).grabfile = { ...grabfile, saveAs, download };
