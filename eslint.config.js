import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'coverage/', 'node_modules/', 'docs/*.global.js'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: {
      globals: {
        globalThis: 'readonly',
        console: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        URL: 'readonly',
        Blob: 'readonly',
        File: 'readonly',
        FileReader: 'readonly',
        Response: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        fetch: 'readonly',
        atob: 'readonly',
        btoa: 'readonly',
      },
    },
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    files: ['test/**', 'scripts/**'],
    languageOptions: { globals: { Buffer: 'readonly' } },
  },
  {
    // Code passed to page.evaluate() runs in the browser page, and the demo page runs in the browser.
    files: ['scripts/browsers.mjs', 'docs/**'],
    languageOptions: {
      globals: { window: 'readonly', document: 'readonly', grabfile: 'readonly', OffscreenCanvas: 'readonly' },
    },
  },
);
