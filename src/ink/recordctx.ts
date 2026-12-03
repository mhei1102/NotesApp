/**
 * Test helper (not used by the app): a 2D context that records every call and property write.
 * Two renderings with equal logs produce identical pixels, so pen-path regressions show up as a
 * different log hash.
 */
export function recordingCtx(): { ctx: CanvasRenderingContext2D; log: string[] } {
  const log: string[] = [];
  let m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const num = (v: unknown) => (typeof v === 'number' ? Number(v.toPrecision(12)) : v);
  const target: Record<string, unknown> = { canvas: { width: 1000, height: 1000 } };
  const handler: ProxyHandler<Record<string, unknown>> = {
    get(t, k) {
      if (k === 'canvas') return t.canvas;
      if (k === 'getTransform') return () => ({ ...m });
      if (k === 'setTransform') {
        return (...a: unknown[]) => {
          const v = a.length === 1 ? a[0] as typeof m : { a: a[0], b: a[1], c: a[2], d: a[3], e: a[4], f: a[5] } as typeof m;
          m = { a: v.a, b: v.b, c: v.c, d: v.d, e: v.e, f: v.f };
          log.push(`setTransform(${[m.a, m.b, m.c, m.d, m.e, m.f].map(num).join(',')})`);
        };
      }
      if (typeof k !== 'string') return undefined;
      if (k in t && typeof t[k] !== 'function') return t[k];
      return (...a: unknown[]) => { log.push(`${k}(${a.map(num).join(',')})`); };
    },
    set(t, k, v) {
      if (typeof k === 'string') { t[k] = v; log.push(`${k}=${num(v)}`); }
      return true;
    },
  };
  return { ctx: new Proxy(target, handler) as unknown as CanvasRenderingContext2D, log };
}

/** FNV-1a over the joined log (compact fixture). */
export function logHash(log: string[]): string {
  let h = 0x811c9dc5;
  const s = log.join('\n');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(16)}:${log.length}`;
}
