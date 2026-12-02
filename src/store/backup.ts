/**
 * `.notesbackup` files: one ZIP with manifest.json, folders.json, notebooks.json, pages/<id>.json,
 * assets.json and assets/<id>. Written entry by entry (one page / asset in memory at a time).
 * Restore validates everything first, then merges record by record (see merge.ts).
 */
import { pageAssetIds, type Asset, type Folder, type Notebook, type Page } from '../model/types';
import type { Backend } from './backend';
import { mergeRecords, orphanPages } from './merge';
import { CUSTOM_TEMPLATES_KEY, type CustomTemplate } from '../model/paper';
import { isTemplate, mergeTemplates } from './customTemplates';

export const BACKUP_FORMAT = 'notesbackup';
export const BACKUP_VERSION = 1;
export const BACKUP_EXT = 'notesbackup';

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: number;
  counts: { folders: number; notebooks: number; pages: number; assets: number };
}
export interface AssetMeta { id: string; name: string; kind: Asset['kind']; mime: string; bytes: number; createdAt: number }

export class BackupError extends Error {}

const enc = new TextEncoder();
const dec = new TextDecoder();
const json = (v: unknown) => enc.encode(JSON.stringify(v));

type Scope = { notebookId?: string };

/** Builds the backup ZIP of the whole library, or of one notebook (with its folder chain). */
export async function writeBackup(b: Backend, scope: Scope = {}, now = Date.now()): Promise<Blob> {
  const { Zip, ZipDeflate, ZipPassThrough } = await import('fflate');
  let folders = await b.getAll<Folder>('folders');
  let notebooks = await b.getAll<Notebook>('notebooks');
  let pageIds = await b.keys('pages');
  let assetIds = await b.keys('assets');
  if (scope.notebookId) {
    const nb = notebooks.find((n) => n.id === scope.notebookId);
    if (!nb) throw new BackupError('missing notebook');
    notebooks = [nb];
    const byId = new Map(folders.map((f) => [f.id, f]));
    const chain: Folder[] = [];
    for (let f = nb.folderId ? byId.get(nb.folderId) : undefined; f && chain.length < 50; f = f.parentId ? byId.get(f.parentId) : undefined) chain.push(f);
    folders = chain;
    pageIds = nb.pageIds;
    assetIds = []; // filled while the pages stream past
  }

  const parts: Uint8Array[] = [];
  let fail: (e: unknown) => void = () => undefined;
  let finish: () => void = () => undefined;
  const finished = new Promise<void>((res, rej) => { finish = res; fail = rej; });
  const zip = new Zip((err, data, final) => {
    if (err) { fail(err); return; }
    parts.push(data);
    if (final) finish();
  });
  const add = (name: string, data: Uint8Array, deflate = true) => {
    const f = deflate ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
    zip.add(f);
    f.push(data, true);
  };

  let pageCount = 0;
  const wanted = new Set(assetIds);
  for (const id of pageIds) {
    const p = await b.get<Page>('pages', id);
    if (!p) continue;
    if (scope.notebookId) for (const a of pageAssetIds(p)) wanted.add(a);
    add(`pages/${p.id}.json`, json(p));
    pageCount++;
  }
  const metas: AssetMeta[] = [];
  for (const id of wanted) {
    const a = await b.get<Asset>('assets', id);
    if (!a) continue;
    // PDFs and images are already compressed: store them as they are.
    add(`assets/${a.id}`, new Uint8Array(await a.blob.arrayBuffer()), false);
    metas.push({ id: a.id, name: a.name, kind: a.kind, mime: a.blob.type, bytes: a.bytes, createdAt: a.createdAt });
  }
  // Custom templates travel with a whole-library backup (their assets are among all assets above).
  if (!scope.notebookId) add('templates.json', json((await b.get<CustomTemplate[]>('meta', CUSTOM_TEMPLATES_KEY)) ?? []));
  add('folders.json', json(folders));
  add('notebooks.json', json(notebooks));
  add('assets.json', json(metas));
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now,
    counts: { folders: folders.length, notebooks: notebooks.length, pages: pageCount, assets: metas.length },
  };
  add('manifest.json', json(manifest));
  zip.end();
  await finished;
  return new Blob(parts as BlobPart[], { type: 'application/zip' });
}

export interface ParsedBackup {
  manifest: BackupManifest;
  folders: Folder[];
  notebooks: Notebook[];
  pages: Page[];
  assets: Asset[];
  /** Custom templates (optional file; older backups have none). */
  templates: CustomTemplate[];
}

/** Unzips and validates a backup file. Throws BackupError on anything unexpected; writes nothing. */
export async function readBackup(file: Blob): Promise<ParsedBackup> {
  const { Unzip, UnzipInflate } = await import('fflate');
  const files = new Map<string, Uint8Array>();
  const unzip = new Unzip((f) => {
    const chunks: Uint8Array[] = [];
    f.ondata = (err, data, final) => {
      if (err) throw new BackupError('corrupt');
      chunks.push(data);
      if (final) files.set(f.name, concat(chunks));
    };
    f.start();
  });
  unzip.register(UnzipInflate);
  const STEP = 1 << 20;
  try {
    for (let at = 0; at < file.size; at += STEP) {
      const chunk = new Uint8Array(await file.slice(at, at + STEP).arrayBuffer());
      unzip.push(chunk, at + STEP >= file.size);
    }
  } catch (e) {
    throw e instanceof BackupError ? e : new BackupError('not a zip');
  }
  const read = <T>(name: string): T => {
    const data = files.get(name);
    if (!data) throw new BackupError(`missing ${name}`);
    try { return JSON.parse(dec.decode(data)) as T; } catch { throw new BackupError(`bad ${name}`); }
  };
  const manifest = read<BackupManifest>('manifest.json');
  if (manifest?.format !== BACKUP_FORMAT || !(manifest.version <= BACKUP_VERSION)) throw new BackupError('not a backup');
  const folders = list<Folder>(read('folders.json'), (f) => typeof f.name === 'string');
  const notebooks = list<Notebook>(read('notebooks.json'), (n) => typeof n.title === 'string' && Array.isArray(n.pageIds));
  const pages: Page[] = [];
  for (const name of files.keys()) {
    if (!/^pages\/[^/]+\.json$/.test(name)) continue;
    const p = read<Page>(name);
    if (!stamped(p) || typeof p.notebookId !== 'string' || !Array.isArray(p.items) || !(p.w > 0) || !(p.h > 0) || !p.paper) {
      throw new BackupError(`bad ${name}`);
    }
    pages.push(p);
  }
  const metas = list<AssetMeta>(read('assets.json'), (a) => a.kind === 'pdf' || a.kind === 'image', false);
  const assets: Asset[] = metas.map((m) => {
    const data = files.get(`assets/${m.id}`);
    if (!data) throw new BackupError(`missing asset ${m.id}`);
    files.delete(`assets/${m.id}`);
    const blob = new Blob([data as BlobPart], { type: m.mime || (m.kind === 'pdf' ? 'application/pdf' : '') });
    return { id: m.id, kind: m.kind, blob, name: String(m.name ?? ''), bytes: blob.size, createdAt: Number(m.createdAt) || 0 };
  });
  const templates = files.has('templates.json') ? list<CustomTemplate>(read('templates.json'), isTemplate, false) : [];
  return { manifest, folders, notebooks, pages, assets, templates };
}

export interface RestoreSummary { added: number; updated: number; unchanged: number; orphans: number }

/** Merges a parsed backup into the store: one transaction per store, referenced data first. */
export async function restoreBackup(b: Backend, data: ParsedBackup): Promise<RestoreSummary> {
  const [lf, ln, lp, la] = await Promise.all([
    b.getAll<Folder>('folders'), b.getAll<Notebook>('notebooks'), b.getAll<Page>('pages'), b.keys('assets'),
  ]);
  const folders = mergeRecords(lf, data.folders);
  const notebooks = mergeRecords(ln, data.notebooks);
  const pages = mergeRecords(lp, data.pages);
  const have = new Set(la);
  const newAssets = data.assets.filter((a) => !have.has(a.id));
  await b.putMany('assets', newAssets);
  await b.putMany('pages', pages.writes);
  await b.putMany('notebooks', notebooks.writes);
  await b.putMany('folders', folders.writes);
  if (data.templates.length) {
    const local = (await b.get<CustomTemplate[]>('meta', CUSTOM_TEMPLATES_KEY)) ?? [];
    await b.put('meta', mergeTemplates(local, data.templates), CUSTOM_TEMPLATES_KEY);
  }
  const nbIds = new Set([...ln, ...data.notebooks].map((n) => n.id));
  const all = [folders, notebooks, pages];
  const sum = (k: 'added' | 'updated' | 'unchanged') => all.reduce((s, r) => s + r[k], 0);
  return {
    added: sum('added') + newAssets.length,
    updated: sum('updated'),
    unchanged: sum('unchanged') + data.assets.length - newAssets.length,
    orphans: orphanPages(data.pages, nbIds).length,
  };
}

export const backupFileName = (now = new Date()) =>
  `notes-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.${BACKUP_EXT}`;

/** Edits newer than the last backup, and that backup (or the oldest such edit) 7+ days old. */
export function needsBackup(lastBackup: number | undefined, edits: number[], now = Date.now()): boolean {
  const since = lastBackup ?? 0;
  const newer = edits.filter((t) => t > since);
  if (newer.length === 0) return false;
  const from = lastBackup ?? Math.min(...newer);
  return now - from >= 7 * 86_400_000;
}

function stamped(x: unknown): x is { id: string; updatedAt: number } {
  const r = x as { id?: unknown; updatedAt?: unknown };
  return !!r && typeof r.id === 'string' && typeof r.updatedAt === 'number';
}

function list<T>(v: unknown, ok: (x: T) => boolean, needStamp = true): T[] {
  if (!Array.isArray(v)) throw new BackupError('not a list');
  for (const x of v) if ((needStamp && !stamped(x)) || (!needStamp && typeof (x as { id?: unknown })?.id !== 'string') || !ok(x as T)) throw new BackupError('bad record');
  return v as T[];
}

function concat(chunks: Uint8Array[]): Uint8Array {
  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
