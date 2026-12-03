/** Pure import planning: sort files by name, split by type, group PDFs. */

export type FileKind = 'pdf' | 'image' | 'other';

export function fileKind(f: { name: string; type: string }): FileKind {
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return 'pdf';
  if (f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic|heif|bmp)$/i.test(f.name)) return 'image';
  return 'other';
}

/** Natural name order ("2.png" before "10.png"). */
export const byName = <T extends { name: string }>(a: T, b: T) =>
  a.name.localeCompare(b.name, 'zh-Hant', { numeric: true, sensitivity: 'base' });

export function splitFiles<T extends { name: string; type: string }>(files: readonly T[]): Record<FileKind, T[]> {
  const out: Record<FileKind, T[]> = { pdf: [], image: [], other: [] };
  for (const f of files) out[fileKind(f)].push(f);
  for (const k of Object.keys(out) as FileKind[]) out[k].sort(byName);
  return out;
}

/** PDFs -> notebooks: one each, or all merged (name order) into one titled after the first. */
export function groupPdfs<T extends { name: string }>(files: readonly T[], merge: boolean): { title: string; files: T[] }[] {
  const sorted = [...files].sort(byName);
  if (merge && sorted.length > 1) return [{ title: titleOf(sorted[0].name), files: sorted }];
  return sorted.map((f) => ({ title: titleOf(f.name), files: [f] }));
}

/** File name without its extension. */
export const titleOf = (name: string) => name.replace(/\.[^./\\]{1,8}$/, '').trim();
