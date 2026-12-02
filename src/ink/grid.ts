/** Uniform spatial grid of item bounds, so the eraser only tests items near the pointer (pure). */
import { boxesOverlap, type Box } from './geometry';

export const GRID_CELL = 64;

export class SpatialGrid {
  private cells = new Map<number, Set<string>>();
  private boxes = new Map<string, Box>();

  constructor(private cell = GRID_CELL) {}

  get size(): number { return this.boxes.size; }

  // Cells are keyed by one number (page coordinates stay far inside ±2^20 cells).
  private key = (cx: number, cy: number) => cx * 2097152 + cy;

  private each(b: Box, fn: (k: number) => void): void {
    const c = this.cell;
    const cx0 = Math.floor(b.x0 / c), cx1 = Math.floor(b.x1 / c);
    const cy0 = Math.floor(b.y0 / c), cy1 = Math.floor(b.y1 / c);
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) fn(this.key(cx, cy));
  }

  insert(id: string, b: Box): void {
    if (this.boxes.has(id)) this.remove(id);
    this.boxes.set(id, b);
    this.each(b, (k) => {
      let set = this.cells.get(k);
      if (!set) { set = new Set(); this.cells.set(k, set); }
      set.add(id);
    });
  }

  remove(id: string): void {
    const b = this.boxes.get(id);
    if (!b) return;
    this.boxes.delete(id);
    this.each(b, (k) => {
      const set = this.cells.get(k);
      if (!set) return;
      set.delete(id);
      if (set.size === 0) this.cells.delete(k);
    });
  }

  /** Ids whose box overlaps `q`. */
  query(q: Box): string[] {
    const out = new Set<string>();
    this.each(q, (k) => {
      const set = this.cells.get(k);
      if (set) for (const id of set) if (!out.has(id) && boxesOverlap(this.boxes.get(id)!, q)) out.add(id);
    });
    return [...out];
  }
}
