import type { Notebook, Page } from '../model/types';
import type { Repo } from './repo';

/** Debounced writes. Records are cloned by the backend at flush time, so callers keep mutating freely. */
export class Saver {
  private pages = new Map<string, Page>();
  private notebooks = new Map<string, Notebook>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> = Promise.resolve();

  /** Called when a write fails; the records stay queued and are retried on the next flush. */
  onError: ((e: unknown) => void) | null = null;

  constructor(private repo: Repo, private delay = 400) {}

  queuePage(p: Page): void { this.pages.set(p.id, p); this.arm(); }
  queueNotebook(nb: Notebook): void { this.notebooks.set(nb.id, nb); this.arm(); }

  get pending(): boolean { return this.pages.size > 0 || this.notebooks.size > 0; }

  flush(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const pages = [...this.pages.values()];
    const notebooks = [...this.notebooks.values()];
    this.pages.clear();
    this.notebooks.clear();
    this.running = this.running.then(async () => {
      try {
        await this.repo.savePages(pages);
      } catch (e) {
        this.requeue(this.pages, pages);
        this.requeue(this.notebooks, notebooks);
        this.onError?.(e);
        return;
      }
      const failed: Notebook[] = [];
      let err: unknown = null;
      for (const nb of notebooks) {
        try { await this.repo.saveNotebook(nb); } catch (e) { failed.push(nb); err = e; }
      }
      if (failed.length) { this.requeue(this.notebooks, failed); this.onError?.(err); }
    });
    return this.running;
  }

  /** Put failed records back unless a newer edit of the same record is already waiting. */
  private requeue<T extends { id: string }>(into: Map<string, T>, recs: T[]): void {
    for (const r of recs) if (!into.has(r.id)) into.set(r.id, r);
  }

  private arm(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delay);
  }
}
