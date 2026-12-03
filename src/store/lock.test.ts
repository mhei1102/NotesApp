import { describe, expect, it } from 'vitest';
import { libraryDocs } from '../search';
import type { Notebook, Page } from '../model/types';
import { checkLock, derive, makeLock } from './lock';
import { hmacSha256, pbkdf2Sha256, sha256 } from './sha256';

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const enc = new TextEncoder();
const subtle = globalThis.crypto.subtle;

describe('pure-JS SHA-256', () => {
  it('matches known vectors', () => {
    expect(hex(sha256(enc.encode('')))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(hex(sha256(enc.encode('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(hex(sha256(enc.encode('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))))
      .toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  });
  it('HMAC matches RFC 4231 case 2', () => {
    expect(hex(hmacSha256(enc.encode('Jefe'), enc.encode('what do ya want for nothing?'))))
      .toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
  });
  it('PBKDF2 matches WebCrypto (incl. long password and 1 iteration)', async () => {
    for (const [pw, iter] of [['password', 1], ['password', 4096], ['肩袖 rotator cuff'.repeat(6), 1000]] as const) {
      const salt = enc.encode('saltSALTsalt');
      const ref = await derive(pw, salt, iter, subtle);
      expect(hex(pbkdf2Sha256(enc.encode(pw), salt, iter))).toBe(ref);
    }
    expect(hex(pbkdf2Sha256(enc.encode('password'), enc.encode('salt'), 2)))
      .toBe('ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43');
  });
});

describe('notebook lock verifier', () => {
  it('WebCrypto path: right and wrong password, hint kept', async () => {
    const lock = await makeLock('cuff-123', ' rotator ', { iter: 2000, subtle });
    expect(lock.algo).toBe('pbkdf2-sha256');
    expect(lock.hint).toBe('rotator');
    expect(await checkLock(lock, 'cuff-123', subtle)).toBe(true);
    expect(await checkLock(lock, 'cuff-124', subtle)).toBe(false);
  });
  it('fallback path works on its own and interoperates with WebCrypto', async () => {
    const lock = await makeLock('密碼', '', { iter: 2000, subtle: null });
    expect(lock.hint).toBeUndefined();
    expect(await checkLock(lock, '密碼', null)).toBe(true);
    expect(await checkLock(lock, '密碼', subtle)).toBe(true);
    expect(await checkLock(lock, 'wrong', null)).toBe(false);
  });
  it('uses a fresh random salt each time', async () => {
    const a = await makeLock('same', '', { iter: 10, subtle });
    const b = await makeLock('same', '', { iter: 10, subtle });
    expect(a.salt).toHaveLength(32);
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });
  it('defaults to at least 150k iterations', async () => {
    const lock = await makeLock('x', '', { subtle });
    expect(lock.iter).toBeGreaterThanOrEqual(150_000);
  });
});

describe('locked notebooks in search', () => {
  it('keep the title but hide their content', () => {
    const paper = { template: 'blank', color: 'white' } as const;
    const text = { type: 'text' as const, id: 't', x: 0, y: 0, w: 10, rotation: 0, text: 'secret cuff', font: 'sans' as const, fontSize: 16, color: '#000', bold: false, italic: false, align: 'left' as const, bg: null };
    const mk = (id: string, lock: boolean): Notebook => ({ id, title: `Book ${id}`, folderId: null, cover: { color: '#000' }, pageIds: [`p${id}`], paper, favorite: false, createdAt: 0, updatedAt: 0, ...(lock ? { lock: { algo: 'pbkdf2-sha256', salt: '', iter: 1, hash: '' } } : {}) });
    const page = (id: string): Page => ({ id: `p${id}`, notebookId: id, w: 1, h: 1, paper, items: [text], updatedAt: 0 });
    const pages = new Map([['p1', page('1')], ['p2', page('2')]]);
    const docs = libraryDocs([], [mk('1', true), mk('2', false)], (id) => pages.get(id), () => undefined, (nb) => !!nb.lock);
    expect(docs.filter((d) => d.kind === 'title').map((d) => d.nbId)).toEqual(['1', '2']);
    expect(docs.filter((d) => d.kind === 'text').map((d) => d.nbId)).toEqual(['2']);
  });
});
