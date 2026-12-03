import { describe, expect, it } from 'vitest';
import { linkFromInput, pageHash, parseAppLink, resolvePageLink, safeUrl, validLink } from './links';
import { parseHash } from '../ui/router';

describe('safeUrl allow-list', () => {
  it('keeps http, https and mailto; bare domains become https', () => {
    expect(safeUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(safeUrl('HTTP://Example.com')).toBe('http://example.com/');
    expect(safeUrl('mailto:a@b.hk')).toBe('mailto:a@b.hk');
    expect(safeUrl('example.com')).toBe('https://example.com/');
    expect(safeUrl('  https://example.com  ')).toBe('https://example.com/');
  });
  it('refuses other schemes in any case or disguise', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' \tjavascript:alert(1)', '\u0001javascript:alert(1)', 'java\tscript:alert(1)',
      'java\nscript:alert(1)', 'data:text/html,<b>x</b>', 'DATA:text/html;base64,AAAA', 'vbscript:x', 'file:///etc/passwd', 'blob:https://a/b', '', '   '])
      expect(safeUrl(bad), JSON.stringify(bad)).toBeNull();
  });
  it('checks stored links again', () => {
    expect(validLink({ kind: 'url', url: 'javascript:x' })).toBeNull();
    expect(validLink({ kind: 'page', notebookId: 'n', pageId: 'p' })).toEqual({ kind: 'page', notebookId: 'n', pageId: 'p' });
    expect(validLink('x')).toBeNull();
  });
});

describe('app page links', () => {
  const base = 'https://notes.example/app/';
  it('round-trips the hash and full address', () => {
    const h = pageHash('nb 1', 'pg/2');
    expect(parseAppLink(h)).toEqual({ notebookId: 'nb 1', pageId: 'pg/2' });
    expect(parseAppLink(base + h, base)).toEqual({ notebookId: 'nb 1', pageId: 'pg/2' });
    expect(parseAppLink(base + 'index.html' + h, base)).toEqual({ notebookId: 'nb 1', pageId: 'pg/2' });
  });
  it('ignores other sites and plain notebook hashes', () => {
    expect(parseAppLink('https://evil.example/#/n/a?p=b', base)).toBeNull();
    expect(parseAppLink('#/n/a')).toBeNull();
    expect(linkFromInput('https://evil.example/#/n/a?p=b', base)).toEqual({ kind: 'url', url: 'https://evil.example/#/n/a?p=b' });
    expect(linkFromInput(base + '#/n/a?p=b', base)).toEqual({ kind: 'page', notebookId: 'a', pageId: 'b' });
  });
  it('router reads the page from the hash', () => {
    expect(parseHash('#/n/abc?p=xyz')).toEqual({ name: 'notebook', id: 'abc', page: 'xyz' });
    expect(parseHash('#/n/abc')).toEqual({ name: 'notebook', id: 'abc' });
  });
  it('resolves by page id: reorder keeps it, delete drops it', () => {
    const l = { kind: 'page' as const, notebookId: 'n', pageId: 'p2' };
    expect(resolvePageLink(l, new Map([['p3', 'n'], ['p2', 'n'], ['p1', 'n']]))).toEqual({ notebookId: 'n', pageId: 'p2' });
    expect(resolvePageLink(l, new Map([['p1', 'n']]))).toBeNull();
    expect(resolvePageLink(l, new Map([['p2', 'm']]))).toEqual({ notebookId: 'm', pageId: 'p2' }); // moved to another notebook
  });
});
