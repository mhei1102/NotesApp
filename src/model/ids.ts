/**
 * Record ids. `crypto.randomUUID` only exists in secure contexts: on plain http to a LAN address
 * (the iPad today) Safari leaves it undefined, so fall back to `getRandomValues` (available
 * everywhere) and only then to Math.random.
 */
type C = { randomUUID?: () => string; getRandomValues?: <T extends Uint8Array>(a: T) => T };

export function uuid(c: C | undefined = (globalThis as { crypto?: C }).crypto): string {
  if (c && typeof c.randomUUID === 'function') {
    try { return c.randomUUID(); } catch { /* insecure context */ }
  }
  const b = new Uint8Array(16);
  let filled = false;
  if (c && typeof c.getRandomValues === 'function') {
    try { c.getRandomValues(b); filled = true; } catch { /* fall through */ }
  }
  if (!filled) for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
