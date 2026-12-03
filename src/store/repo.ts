import {
  clonePage, makePage, newId, pageAssetIds, type Asset, type Folder, type Item, type Notebook, type NotebookKind, type Page, type Paper,
} from '../model/types';
import { CUSTOM_TEMPLATES_KEY, type CustomTemplate } from '../model/paper';
import type { Backend } from './backend';
import { addTemplate, removeTemplate, renameTemplate } from './customTemplates';
import type { ElementCollection } from '../model/elements';
import { addPattern, elementAssetRefs, removePattern, TAPE_PATTERNS_KEY, type TapePatternRec } from './elements';

export interface NewNotebook {
  title: string;
  folderId: string | null;
  w: number;
  h: number;
  paper: Paper;
  coverColor: string;
  coverDesign?: string;
  /** 'board': one endless whiteboard page. */
  kind?: NotebookKind;
}

const live = <T extends { deletedAt?: number }>(xs: T[]) => xs.filter((x) => x.deletedAt === undefined);

/** The only door to stored data. UI never touches the backend directly. */
export class Repo {
  constructor(readonly b: Backend, private now: () => number = Date.now) {}

  /** Asset ids still referenced outside stored pages (e.g. a copied image on the clipboard); never purged. */
  extraAssetRefs: () => Iterable<string> = () => [];

  // ---- reads (tombstones excluded) ----
  async folders(): Promise<Folder[]> { return live(await this.b.getAll<Folder>('folders')); }
  async notebooks(): Promise<Notebook[]> { return live(await this.b.getAll<Notebook>('notebooks')); }
  async notebook(id: string): Promise<Notebook | undefined> {
    const n = await this.b.get<Notebook>('notebooks', id);
    return n && n.deletedAt === undefined ? n : undefined;
  }
  async page(id: string): Promise<Page | undefined> {
    const p = await this.b.get<Page>('pages', id);
    return p && p.deletedAt === undefined ? p : undefined;
  }
  async pages(nb: Notebook): Promise<Page[]> {
    const ps = await Promise.all(nb.pageIds.map((id) => this.page(id)));
    return ps.filter((p): p is Page => !!p);
  }
  /** Every live page (search index). */
  async allPages(): Promise<Page[]> { return live(await this.b.getAll<Page>('pages')); }
  meta<T>(key: string): Promise<T | undefined> { return this.b.get<T>('meta', key); }
  setMeta(key: string, value: unknown): Promise<void> { return this.b.put('meta', value, key); }

  // ---- plain writes ----
  saveNotebook(nb: Notebook): Promise<void> { return this.b.put('notebooks', nb); }
  savePages(ps: Page[]): Promise<void> { return ps.length ? this.b.putMany('pages', ps) : Promise.resolve(); }
  private saveFolder(f: Folder): Promise<void> { return this.b.put('folders', f); }

  // ---- assets (PDF / image bytes, shared by every page that references them) ----
  saveAsset(a: Asset): Promise<void> { return this.b.put('assets', a); }
  asset(id: string): Promise<Asset | undefined> { return this.b.get<Asset>('assets', id); }
  async hasAsset(id: string): Promise<boolean> { return (await this.b.keys('assets')).includes(id); }
  /** Extracted PDF text cache (see search/pdfrects.ts for the shape). */
  pdfText<T>(assetId: string): Promise<T | undefined> { return this.b.get<T>('pdfText', assetId); }
  savePdfText(rec: { id: string }): Promise<void> { return this.b.put('pdfText', rec); }

  /** Hard-removes assets no live (non-tombstoned) page references. Run after hard deletes only. */
  async purgeAssets(): Promise<string[]> {
    const used = new Set<string>(this.extraAssetRefs());
    for (const t of await this.customTemplates()) used.add(t.assetId);
    for (const id of elementAssetRefs(await this.b.getAll<ElementCollection>('elements')).keys()) used.add(id);
    for (const t of await this.tapePatterns()) used.add(t.assetId);
    for (const c of await this.b.getAll<{ assetId: string; deletedAt?: number }>('clips')) if (c.deletedAt === undefined) used.add(c.assetId);
    for (const p of await this.b.getAll<Page>('pages')) {
      if (p.deletedAt === undefined) for (const id of pageAssetIds(p)) used.add(id);
    }
    const unused = (await this.b.keys('assets')).filter((k) => !used.has(k));
    await this.b.remove('assets', unused);
    await this.b.remove('pdfText', unused);
    return unused;
  }

  // ---- custom templates (their assets stay while listed here or used by a page) ----
  async customTemplates(): Promise<CustomTemplate[]> { return (await this.meta<CustomTemplate[]>(CUSTOM_TEMPLATES_KEY)) ?? []; }
  private async editTemplates(fn: (l: CustomTemplate[]) => CustomTemplate[]) { await this.setMeta(CUSTOM_TEMPLATES_KEY, fn(await this.customTemplates())); }
  addCustomTemplate(t: CustomTemplate) { return this.editTemplates((l) => addTemplate(l, t)); }
  renameCustomTemplate(id: string, name: string) { return this.editTemplates((l) => renameTemplate(l, id, name)); }
  deleteCustomTemplate(id: string) { return this.editTemplates((l) => removeTemplate(l, id)); }

  // ---- element collections (tombstoned like pages) and custom tape patterns ----
  async elementCollections(): Promise<ElementCollection[]> { return this.b.getAll<ElementCollection>('elements'); }
  saveCollections(cs: ElementCollection[]): Promise<void> { return cs.length ? this.b.putMany('elements', cs) : Promise.resolve(); }
  async tapePatterns(): Promise<TapePatternRec[]> { return (await this.meta<TapePatternRec[]>(TAPE_PATTERNS_KEY)) ?? []; }
  async addTapePattern(p: TapePatternRec) { await this.setMeta(TAPE_PATTERNS_KEY, addPattern(await this.tapePatterns(), p)); }
  async removeTapePattern(id: string) { await this.setMeta(TAPE_PATTERNS_KEY, removePattern(await this.tapePatterns(), id)); await this.purgeAssets(); }

  // ---- create ----
  async createFolder(name: string, parentId: string | null): Promise<Folder> {
    const t = this.now();
    const f: Folder = { id: newId(), name, parentId, createdAt: t, updatedAt: t };
    await this.saveFolder(f);
    return f;
  }

  async createNotebook(o: NewNotebook): Promise<Notebook> {
    const t = this.now();
    const id = newId();
    const page = makePage(id, o.w, o.h, o.paper, t);
    const nb: Notebook = {
      id, title: o.title, folderId: o.folderId, cover: o.coverDesign ? { color: o.coverColor, design: o.coverDesign } : { color: o.coverColor }, pageIds: [page.id],
      paper: { ...o.paper }, favorite: false, createdAt: t, updatedAt: t,
    };
    if (o.kind === 'board') { nb.kind = 'board'; page.board = true; }
    await this.savePages([page]);
    await this.saveNotebook(nb);
    return nb;
  }

  /** Notebook with the given pages (e.g. one per PDF page, optionally with items already on them). */
  async createNotebookFromPages(o: Omit<NewNotebook, 'w' | 'h' | 'paper'>, specs: { w: number; h: number; paper: Paper; items?: Item[] }[]): Promise<Notebook> {
    const t = this.now();
    const id = newId();
    const pages = specs.map((sp) => ({ ...makePage(id, sp.w, sp.h, sp.paper, t), items: sp.items ?? [] }));
    const nb: Notebook = {
      id, title: o.title, folderId: o.folderId, cover: { color: o.coverColor }, pageIds: pages.map((p) => p.id),
      paper: { template: 'blank', color: 'white' }, favorite: false, createdAt: t, updatedAt: t,
    };
    await this.savePages(pages);
    await this.saveNotebook(nb);
    return nb;
  }

  async duplicateNotebook(id: string, title: string): Promise<Notebook | undefined> {
    const src = await this.notebook(id);
    if (!src) return undefined;
    const t = this.now();
    const nid = newId();
    const pages = (await this.pages(src)).map((p) => clonePage(p, nid, t));
    const nb: Notebook = {
      ...structuredClone(src), id: nid, title, pageIds: pages.map((p) => p.id),
      favorite: false, createdAt: t, updatedAt: t,
    };
    delete nb.trashedAt;
    await this.savePages(pages);
    await this.saveNotebook(nb);
    return nb;
  }

  /** Copies pages (new page and item ids, assets shared) to the end of notebook `targetId`. */
  async copyPagesTo(targetId: string, pages: readonly Page[]): Promise<Notebook | undefined> {
    const nb = await this.notebook(targetId);
    if (!nb || pages.length === 0) return nb;
    const t = this.now();
    const copies = pages.map((p) => clonePage(p, targetId, t));
    await this.savePages(copies);
    const next = { ...nb, pageIds: [...nb.pageIds, ...copies.map((p) => p.id)], updatedAt: t };
    await this.saveNotebook(next);
    return next;
  }

  // ---- edit ----
  async updateNotebook(id: string, patch: Partial<Pick<Notebook, 'title' | 'folderId' | 'favorite' | 'cover' | 'lock'>>) {
    const nb = await this.notebook(id);
    if (!nb) return;
    const next = { ...nb, ...patch, updatedAt: this.now() };
    if ('lock' in patch && !patch.lock) delete next.lock;
    await this.saveNotebook(next);
  }

  async updateFolder(id: string, patch: Partial<Pick<Folder, 'color' | 'icon'>>): Promise<void> {
    const f = (await this.folders()).find((x) => x.id === id);
    if (f) await this.saveFolder({ ...f, ...patch, updatedAt: this.now() });
  }

  async renameFolder(id: string, name: string): Promise<void> {
    const f = (await this.folders()).find((x) => x.id === id);
    if (f) await this.saveFolder({ ...f, name, updatedAt: this.now() });
  }

  /** Refuses to move a folder into itself or one of its descendants. */
  async moveFolder(id: string, parentId: string | null): Promise<boolean> {
    const all = await this.folders();
    const f = all.find((x) => x.id === id);
    if (!f) return false;
    if (parentId !== null && (parentId === id || descendants(all, id).has(parentId))) return false;
    await this.saveFolder({ ...f, parentId, updatedAt: this.now() });
    return true;
  }

  // ---- trash ----
  async trashNotebook(id: string): Promise<void> {
    const nb = await this.notebook(id);
    if (nb) { const t = this.now(); await this.saveNotebook({ ...nb, trashedAt: t, updatedAt: t }); }
  }

  /** Trashes the folder and everything inside it with one shared stamp. */
  async trashFolder(id: string): Promise<void> {
    const t = this.now();
    const { folders, notebooks } = await this.subtree(id);
    await this.b.putMany('folders', folders.filter((f) => f.trashedAt === undefined)
      .map((f) => ({ ...f, trashedAt: t, updatedAt: t })));
    await this.b.putMany('notebooks', notebooks.filter((n) => n.trashedAt === undefined)
      .map((n) => ({ ...n, trashedAt: t, updatedAt: t })));
  }

  async restoreNotebook(id: string): Promise<void> {
    const nb = await this.notebook(id);
    if (!nb) return;
    const parentOk = nb.folderId === null || (await this.folders()).some((f) => f.id === nb.folderId && f.trashedAt === undefined);
    const next: Notebook = { ...nb, folderId: parentOk ? nb.folderId : null, updatedAt: this.now() };
    delete next.trashedAt;
    await this.saveNotebook(next);
  }

  async restoreFolder(id: string): Promise<void> {
    const t = this.now();
    const all = await this.folders();
    const f = all.find((x) => x.id === id);
    if (!f || f.trashedAt === undefined) return;
    const stamp = f.trashedAt;
    const { folders, notebooks } = await this.subtree(id);
    const parentOk = f.parentId === null || all.some((x) => x.id === f.parentId && x.trashedAt === undefined);
    const untrash = <T extends { trashedAt?: number; updatedAt: number }>(x: T): T => {
      const y = { ...x, updatedAt: t };
      delete y.trashedAt;
      return y;
    };
    await this.b.putMany('folders', folders.filter((x) => x.trashedAt === stamp).map((x) =>
      x.id === id ? { ...untrash(x), parentId: parentOk ? x.parentId : null } : untrash(x)));
    await this.b.putMany('notebooks', notebooks.filter((x) => x.trashedAt === stamp).map(untrash));
  }

  /** Top-level trash entries: trashed items whose parent was not trashed together with them. */
  async trash(): Promise<{ folders: Folder[]; notebooks: Notebook[] }> {
    const fs = await this.folders();
    const byId = new Map(fs.map((f) => [f.id, f]));
    const withParent = (parent: string | null, stamp: number) => parent !== null && byId.get(parent)?.trashedAt === stamp;
    return {
      folders: fs.filter((f) => f.trashedAt !== undefined && !withParent(f.parentId, f.trashedAt)),
      notebooks: (await this.notebooks()).filter((n) => n.trashedAt !== undefined && !withParent(n.folderId, n.trashedAt)),
    };
  }

  /** Tombstone (deletedAt) a trashed notebook; ink is dropped, ids stay for later sync. */
  async deleteNotebookForever(id: string): Promise<void> {
    const nb = await this.notebook(id);
    if (nb) await this.tombstone([], [nb]);
  }

  async deleteFolderForever(id: string): Promise<void> {
    const f = (await this.folders()).find((x) => x.id === id);
    if (!f || f.trashedAt === undefined) return;
    const { folders, notebooks } = await this.subtree(id);
    await this.tombstone(folders.filter((x) => x.trashedAt === f.trashedAt), notebooks.filter((x) => x.trashedAt === f.trashedAt));
  }

  /** The one hard delete: removes every trashed record and its pages. */
  async emptyTrash(): Promise<void> {
    const fs = (await this.b.getAll<Folder>('folders')).filter((f) => f.trashedAt !== undefined);
    const ns = (await this.b.getAll<Notebook>('notebooks')).filter((n) => n.trashedAt !== undefined);
    await this.b.remove('pages', ns.flatMap((n) => n.pageIds));
    await this.b.remove('notebooks', ns.map((n) => n.id));
    await this.b.remove('folders', fs.map((f) => f.id));
    await this.purgeAssets();
  }

  private async tombstone(folders: Folder[], notebooks: Notebook[]): Promise<void> {
    const t = this.now();
    const pages = (await Promise.all(notebooks.map((n) => this.pages(n)))).flat();
    await this.b.putMany('pages', pages.map((p) => ({ ...p, items: [], deletedAt: t, updatedAt: t })));
    await this.b.putMany('notebooks', notebooks.map((n) => ({ ...n, deletedAt: t, updatedAt: t })));
    await this.b.putMany('folders', folders.map((f) => ({ ...f, deletedAt: t, updatedAt: t })));
    await this.purgeAssets();
  }

  /** The folder itself, all descendant folders and the notebooks inside any of them. */
  private async subtree(id: string): Promise<{ folders: Folder[]; notebooks: Notebook[] }> {
    const all = await this.folders();
    const ids = descendants(all, id);
    ids.add(id);
    return {
      folders: all.filter((f) => ids.has(f.id)),
      notebooks: (await this.notebooks()).filter((n) => n.folderId !== null && ids.has(n.folderId)),
    };
  }
}

export function descendants(all: Folder[], id: string): Set<string> {
  const out = new Set<string>();
  const walk = (pid: string) => {
    for (const f of all) if (f.parentId === pid && !out.has(f.id)) { out.add(f.id); walk(f.id); }
  };
  walk(id);
  return out;
}
