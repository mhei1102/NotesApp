import { describe, expect, it } from 'vitest';
import { uuid } from './ids';
import { cloneFallback } from '../compat';
import { isNoise } from '../ui/crash';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('uuid', () => {
  it('uses randomUUID when present', () => {
    expect(uuid({ randomUUID: () => 'x' })).toBe('x');
  });
  it('falls back to getRandomValues on insecure origins (no randomUUID)', () => {
    let used = false;
    const id = uuid({ getRandomValues: (a) => { used = true; a.fill(7); return a; } });
    expect(used).toBe(true);
    expect(id).toMatch(V4);
  });
  it('survives a randomUUID that throws and a missing crypto', () => {
    expect(uuid({ randomUUID: () => { throw new Error('insecure'); }, getRandomValues: (a) => a })).toMatch(V4);
    expect(uuid(undefined)).toMatch(V4);
    const seen = new Set(Array.from({ length: 500 }, () => uuid(undefined)));
    expect(seen.size).toBe(500);
  });
});

describe('structuredClone fallback', () => {
  it('deep copies records with typed arrays, blobs and cycles', () => {
    const blob = new Blob(['a']);
    const src: Record<string, unknown> = { a: [1, { b: 2 }], f: new Float32Array([1, 2]), blob, d: new Date(5), m: new Map([[1, 'x']]) };
    src.self = src;
    const c = cloneFallback(src);
    expect(c).not.toBe(src);
    expect(c.a).toEqual([1, { b: 2 }]);
    expect(c.a).not.toBe(src.a);
    expect(c.f).toEqual(new Float32Array([1, 2]));
    expect(c.f).not.toBe(src.f);
    expect(c.blob).toBe(blob);
    expect((c.d as Date).getTime()).toBe(5);
    expect(c.self).toBe(c);
    expect(cloneFallback(c)).toEqual(structuredClone(c));
  });
});

describe('crash handler noise filter', () => {
  it('ignores aborts and ResizeObserver loops only', () => {
    expect(isNoise({ name: 'AbortError' })).toBe(true);
    expect(isNoise(new Error('ResizeObserver loop completed with undelivered notifications.'))).toBe(true);
    expect(isNoise(new TypeError('x is undefined'))).toBe(false);
  });
});
