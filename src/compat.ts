/**
 * Tiny fallbacks for APIs older iPad Safari lacks. Imported first by main.tsx.
 * - structuredClone: Safari < 15.4. Records only hold plain data, typed arrays and Blobs.
 */
export function cloneFallback<T>(v: T, seen = new Map<unknown, unknown>()): T {
  if (v === null || typeof v !== 'object') return v;
  if (seen.has(v)) return seen.get(v) as T;
  if (typeof Blob !== 'undefined' && v instanceof Blob) return v; // immutable
  if (v instanceof Date) return new Date(v.getTime()) as T;
  if (ArrayBuffer.isView(v)) return (v as unknown as { slice(): unknown }).slice() as T;
  if (v instanceof ArrayBuffer) return v.slice(0) as T;
  if (v instanceof Map) {
    const m = new Map(); seen.set(v, m);
    v.forEach((val, k) => m.set(cloneFallback(k, seen), cloneFallback(val, seen)));
    return m as T;
  }
  if (v instanceof Set) {
    const s = new Set(); seen.set(v, s);
    v.forEach((val) => s.add(cloneFallback(val, seen)));
    return s as T;
  }
  const out: Record<string, unknown> | unknown[] = Array.isArray(v) ? [] : {};
  seen.set(v, out);
  for (const k of Object.keys(v)) (out as Record<string, unknown>)[k] = cloneFallback((v as Record<string, unknown>)[k], seen);
  return out as T;
}

const g = globalThis as { structuredClone?: unknown };
if (typeof g.structuredClone !== 'function') g.structuredClone = (v: unknown) => cloneFallback(v);
