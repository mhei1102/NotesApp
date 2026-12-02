/** Least-recently-used map bounded by a total pixel budget. Pure; `release` frees evicted values. */
export class PixelLru<V> {
  private map = new Map<string, { v: V; px: number }>();
  private used = 0;

  constructor(private budget: number, private release: (v: V) => void) {}

  get total(): number { return this.used; }
  get size(): number { return this.map.size; }
  has(key: string): boolean { return this.map.has(key); }

  /** Returns the value without touching its LRU position. */
  peek(key: string): V | undefined { return this.map.get(key)?.v; }

  /** Returns the value and marks it most recently used. */
  get(key: string): V | undefined {
    const e = this.map.get(key);
    if (!e) return undefined;
    this.map.delete(key);
    this.map.set(key, e);
    return e.v;
  }

  /** Inserts (or replaces) and evicts least-recently-used entries until within budget. The new entry always stays. */
  set(key: string, v: V, px: number): void {
    this.delete(key);
    this.map.set(key, { v, px });
    this.used += px;
    for (const [k, e] of this.map) {
      if (this.used <= this.budget || k === key) break;
      this.map.delete(k);
      this.used -= e.px;
      this.release(e.v);
    }
  }

  delete(key: string): void {
    const e = this.map.get(key);
    if (!e) return;
    this.map.delete(key);
    this.used -= e.px;
    this.release(e.v);
  }

  /** Keys in LRU order (oldest first). */
  keys(): string[] { return [...this.map.keys()]; }

  clear(): void {
    for (const e of this.map.values()) this.release(e.v);
    this.map.clear();
    this.used = 0;
  }
}
