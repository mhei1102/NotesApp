/** Custom template list bookkeeping (pure; stored in meta `customTemplates`). */
import type { CustomTemplate } from '../model/paper';

export const addTemplate = (list: readonly CustomTemplate[], t: CustomTemplate): CustomTemplate[] =>
  [...list.filter((x) => x.id !== t.id), t];

export const renameTemplate = (list: readonly CustomTemplate[], id: string, name: string): CustomTemplate[] =>
  list.map((x) => (x.id === id ? { ...x, name: name.trim() || x.name } : x));

/** Drops the entry only: pages already using its asset keep it alive (see Repo.purgeAssets). */
export const removeTemplate = (list: readonly CustomTemplate[], id: string): CustomTemplate[] => list.filter((x) => x.id !== id);

/** Backup merge: entries from the file are added; existing ids keep their local name. */
export function mergeTemplates(local: readonly CustomTemplate[], incoming: readonly CustomTemplate[]): CustomTemplate[] {
  const have = new Set(local.map((t) => t.id));
  return [...local, ...incoming.filter((t) => !have.has(t.id))];
}

export const isTemplate = (x: unknown): x is CustomTemplate => {
  const t = x as CustomTemplate;
  return !!t && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.assetId === 'string'
    && (t.kind === 'pdf' || t.kind === 'image') && t.w > 0 && t.h > 0;
};
