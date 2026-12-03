/** Library operations on several items at once, plus notebook info and quick notes. */
import { pageAssetIds, type Folder, type Notebook, type Paper } from '../../model/types';
import { COVER_COLORS } from '../../model/paper';
import { descendants } from '../../store/repo';
import type { Repo } from '../../store';
import { S } from '../strings';
import { isSealed } from '../lockSession';
import { quickNoteTitle } from './logic';

export interface Picked { folders: string[]; notebooks: string[] }

/** Moves items; a folder is never moved into itself or one of its subfolders. */
export async function moveMany(repo: Repo, p: Picked, to: string | null): Promise<void> {
  for (const id of p.folders) if (id !== to) await repo.moveFolder(id, to);
  for (const id of p.notebooks) await repo.updateNotebook(id, { folderId: to });
}

/** Favourite all; when every picked notebook already is one, unfavourite all. */
export async function favouriteMany(repo: Repo, ids: string[], notebooks: Notebook[]): Promise<void> {
  const picked = notebooks.filter((n) => ids.includes(n.id));
  const on = !picked.every((n) => n.favorite);
  for (const n of picked) await repo.updateNotebook(n.id, { favorite: on });
}

export async function trashMany(repo: Repo, p: Picked): Promise<void> {
  for (const id of p.folders) await repo.trashFolder(id);
  for (const id of p.notebooks) await repo.trashNotebook(id);
}

/** Copies notebooks (sealed ones are skipped) and whole folder trees. Returns how many were skipped. */
export async function duplicateMany(repo: Repo, p: Picked, folders: Folder[], notebooks: Notebook[]): Promise<number> {
  let skipped = 0;
  const copyNb = async (n: Notebook, folderId: string | null, title: string) => {
    if (isSealed(n)) { skipped++; return; }
    const c = await repo.duplicateNotebook(n.id, title);
    if (c && c.folderId !== folderId) await repo.updateNotebook(c.id, { folderId });
  };
  const live = notebooks.filter((n) => n.trashedAt === undefined);
  const liveF = folders.filter((f) => f.trashedAt === undefined);
  const copyFolder = async (f: Folder, parentId: string | null, name: string) => {
    const c = await repo.createFolder(name, parentId);
    if (f.color || f.icon) await repo.updateFolder(c.id, { color: f.color, icon: f.icon });
    for (const n of live.filter((x) => x.folderId === f.id)) await copyNb(n, c.id, n.title);
    for (const sub of liveF.filter((x) => x.parentId === f.id)) await copyFolder(sub, c.id, sub.name);
  };
  // A picked folder inside another picked folder is copied with its parent only.
  const inside = new Set(p.folders.flatMap((id) => [...descendants(liveF, id)]));
  for (const id of p.folders) {
    const f = liveF.find((x) => x.id === id);
    if (f && !inside.has(id)) await copyFolder(f, f.parentId, f.name + S.copySuffix);
  }
  for (const id of p.notebooks) {
    const n = live.find((x) => x.id === id);
    if (n && !(n.folderId && inside.has(n.folderId)) && !p.folders.includes(n.folderId ?? '')) await copyNb(n, n.folderId, n.title + S.copySuffix);
  }
  return skipped;
}

/** Notebook ids in picked notebooks and inside picked folders (for a backup). */
export function notebooksIn(p: Picked, folders: Folder[], notebooks: Notebook[]): Notebook[] {
  const fids = new Set(p.folders.flatMap((id) => [id, ...descendants(folders, id)]));
  return notebooks.filter((n) => n.trashedAt === undefined && (p.notebooks.includes(n.id) || (n.folderId !== null && fids.has(n.folderId))));
}

export interface NotebookInfo { pages: number; bytes: number }

/** Stored size: page records as JSON plus each referenced asset once. */
export async function notebookInfo(repo: Repo, nb: Notebook): Promise<NotebookInfo> {
  const pages = await repo.pages(nb);
  let bytes = 0;
  const assets = new Set<string>();
  for (const p of pages) {
    bytes += new Blob([JSON.stringify(p)]).size;
    for (const id of pageAssetIds(p)) assets.add(id);
  }
  for (const id of assets) bytes += (await repo.asset(id))?.bytes ?? 0;
  return { pages: pages.length, bytes };
}

export interface LastPaper { w: number; h: number; paper: Paper }
export const LAST_PAPER_KEY = 'lastPaper';
const FALLBACK: LastPaper = { w: 595, h: 842, paper: { template: 'ruled', color: 'white' } };

/** A notebook titled with the date and time, on the last used paper. */
export async function quickNote(repo: Repo, folderId: string | null): Promise<Notebook> {
  const last = (await repo.meta<LastPaper>(LAST_PAPER_KEY)) ?? FALLBACK;
  const coverColor = COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)];
  return repo.createNotebook({ title: quickNoteTitle(new Date()), folderId, w: last.w, h: last.h, paper: last.paper, coverColor });
}
