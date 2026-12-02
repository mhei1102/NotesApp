/** Hands a finished file to the user: share sheet (iPad: Files, AirDrop) when possible, else a download. */

export const safeFileName = (title: string, ext: string) =>
  `${title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 120) || 'notes'}.${ext}`;

export function canShareFile(file: File): boolean {
  try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; }
}

export function download(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * 'done' when shared, cancelled or downloaded; 'tap' when the browser wants a fresh tap first
 * (Safari drops the user gesture during a long export) — call `shareFile` from a click then.
 */
export async function deliver(file: File): Promise<'done' | 'tap'> {
  if (!canShareFile(file)) { download(file); return 'done'; }
  try {
    await navigator.share({ files: [file] });
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === 'NotAllowedError') return 'tap';
    if (name !== 'AbortError') { download(file); }
  }
  return 'done';
}

export function shareFile(file: File): Promise<void> {
  return navigator.share({ files: [file] }).catch((e) => {
    if ((e as { name?: string })?.name !== 'AbortError') download(file);
  });
}
