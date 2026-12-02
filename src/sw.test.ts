import { describe, expect, it } from 'vitest';
import { precacheList, swSource } from '../tools/vite-sw.mjs';

describe('service worker asset list', () => {
  const list = precacheList([
    'assets/index-abc123.js', '/assets/index-def.css', './icon-192.png', 'assets/pdf.worker.min-9f.mjs',
    'pdfjs/cmaps/UniGB-UCS2-H.bcmap', 'sw.js', 'index.html', 'assets/index-abc123.js', 'assets/x.js.map', 'manifest.webmanifest',
  ]);

  it('emits relative URLs only (works under a sub-path)', () => {
    for (const u of list) {
      expect(u.startsWith('/')).toBe(false);
      expect(/^[a-z]+:/i.test(u)).toBe(false);
    }
  });

  it('keeps the shell, hashed files and the pdf.js worker; skips lazy pdf.js data, maps and itself', () => {
    expect(list).toEqual([
      './', 'assets/index-abc123.js', 'assets/index-def.css', 'assets/pdf.worker.min-9f.mjs', 'icon-192.png',
      'manifest.webmanifest', 'index.html',
    ]);
  });

  it('fills the template', () => {
    expect(swSource('v1', ['./'], 'const V = __VERSION__; const P = __PRECACHE__;')).toBe('const V = "v1"; const P = ["./"];');
  });
});
