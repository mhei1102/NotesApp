/**
 * Notebook password verifier. Only a PBKDF2-HMAC-SHA-256 hash is stored; the note data itself is
 * NOT encrypted. WebCrypto is used when present, otherwise the pure-JS twin (same output).
 */
import type { NotebookLock } from '../model/types';
import { pbkdf2Sha256 } from './sha256';

export const LOCK_ITERATIONS = 200_000;

const enc = new TextEncoder();
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((x) => parseInt(x, 16)));

type Subtle = Pick<SubtleCrypto, 'importKey' | 'deriveBits'>;
const webSubtle = (): Subtle | null => {
  try { return globalThis.crypto?.subtle ?? null; } catch { return null; }
};

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(out);
  else for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
}

/** PBKDF2 hash (hex). `subtle` null forces the pure-JS path. */
export async function derive(password: string, salt: Uint8Array, iter: number, subtle: Subtle | null = webSubtle()): Promise<string> {
  const pw = enc.encode(password.normalize('NFC'));
  if (subtle) {
    try {
      const key = await subtle.importKey('raw', pw as BufferSource, 'PBKDF2', false, ['deriveBits']);
      const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, key, 256);
      return hex(new Uint8Array(bits));
    } catch { /* fall through to pure JS */ }
  }
  await new Promise((r) => setTimeout(r, 0)); // let a spinner paint before the busy loop
  return hex(pbkdf2Sha256(pw, salt, iter));
}

export async function makeLock(password: string, hint: string, o: { iter?: number; subtle?: Subtle | null } = {}): Promise<NotebookLock> {
  const salt = randomBytes(16);
  const iter = o.iter ?? LOCK_ITERATIONS;
  const hash = await derive(password, salt, iter, o.subtle === undefined ? webSubtle() : o.subtle);
  const lock: NotebookLock = { algo: 'pbkdf2-sha256', salt: hex(salt), iter, hash };
  if (hint.trim()) lock.hint = hint.trim();
  return lock;
}

export async function checkLock(lock: NotebookLock, password: string, subtle: Subtle | null = webSubtle()): Promise<boolean> {
  const got = await derive(password, unhex(lock.salt), lock.iter, subtle);
  let diff = got.length ^ lock.hash.length;
  for (let i = 0; i < got.length && i < lock.hash.length; i++) diff |= got.charCodeAt(i) ^ lock.hash.charCodeAt(i);
  return diff === 0;
}

/** Shown after this many wrong tries. */
export const HINT_AFTER = 3;
