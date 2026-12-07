import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extensionFor, sanitizeFilename, typeFor } from '../dist/index.js';

describe('sanitizeFilename', () => {
  it('replaces characters that Windows, macOS or Linux reject', () => {
    assert.equal(sanitizeFilename('Q3 report: final?'), 'Q3 report_ final_');
    assert.equal(sanitizeFilename('a/b\\c<d>e|f*g"h.txt'), 'a_b_c_d_e_f_g_h.txt');
    assert.equal(sanitizeFilename('tab\there\nnew\u0000line\u007f.txt'), 'tab_here_new_line_.txt');
  });

  it('keeps Unicode, spaces inside the name and emoji', () => {
    assert.equal(sanitizeFilename('Zoë – résumé 📄.pdf'), 'Zoë – résumé 📄.pdf');
  });

  it('trims spaces and dots from both ends', () => {
    assert.equal(sanitizeFilename('  notes.txt. '), 'notes.txt');
    assert.equal(sanitizeFilename('..hidden.txt'), 'hidden.txt');
  });

  it('avoids reserved Windows names, with or without an extension', () => {
    assert.equal(sanitizeFilename('CON'), '_CON');
    assert.equal(sanitizeFilename('nul.txt'), '_nul.txt');
    assert.equal(sanitizeFilename('com1.json'), '_com1.json');
    assert.equal(sanitizeFilename('console.log'), 'console.log');
  });

  it('adds an extension from the MIME type when the name has none', () => {
    assert.equal(sanitizeFilename('data', 'application/json'), 'data.json');
    assert.equal(sanitizeFilename('photo', 'image/jpeg'), 'photo.jpg');
    assert.equal(sanitizeFilename('table', 'text/csv;charset=utf-8'), 'table.csv');
    assert.equal(sanitizeFilename('notes.md', 'text/plain'), 'notes.md');
    assert.equal(sanitizeFilename('blob', 'application/x-unknown'), 'blob');
  });

  it('uses "download" when there is no name', () => {
    assert.equal(sanitizeFilename(), 'download');
    assert.equal(sanitizeFilename('', 'text/plain'), 'download.txt');
    assert.equal(sanitizeFilename(null, 'image/png'), 'download.png');
    assert.equal(sanitizeFilename('...'), 'download');
    assert.equal(sanitizeFilename('.json'), 'json');
  });

  it('shortens long names to 200 characters and keeps the extension', () => {
    const long = sanitizeFilename('a'.repeat(300) + '.csv');
    assert.equal(long.length, 200);
    assert.ok(long.endsWith('a.csv'));
    assert.equal(sanitizeFilename('b'.repeat(300)).length, 200);
    assert.equal(sanitizeFilename('c'.repeat(300), 'application/json').length, 200);
  });
});

describe('MIME types', () => {
  it('maps types to extensions and back', () => {
    assert.equal(extensionFor('image/svg+xml'), 'svg');
    assert.equal(extensionFor('TEXT/HTML; charset=utf-8'), 'html');
    assert.equal(extensionFor('application/xml'), 'xml');
    assert.equal(extensionFor('application/octet-stream'), '');
    assert.equal(typeFor('photo.JPEG'), 'image/jpeg');
    assert.equal(typeFor('report.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    assert.equal(typeFor('archive.unknownext'), '');
    assert.equal(typeFor('README'), '');
  });
});
