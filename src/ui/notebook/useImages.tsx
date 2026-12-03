import { useEffect, useRef, type RefObject } from 'react';
import { clipboardItems, imageBitmaps, type Engine, type NewImage } from '../../ink';
import type { Store } from '../../store';
import { isImageFile, prepareImage } from '../imageImport';
import { editorTookPaste } from './richdom';
import { usePane } from '../split/pane';

const isField = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA)$/.test(t.tagName));

/**
 * Image insertion: file picker, paste (event with image data, ⌘V, the paste bubble reading the
 * system clipboard) and desktop drag-and-drop onto the page.
 */
export function useImages(engine: () => Engine | null, store: Store, surface: RefObject<HTMLDivElement | null>, onInserted: () => void, onFail: () => void) {
  const pane = usePane();
  const input = useRef<HTMLInputElement>(null);
  const cb = useRef({ onInserted, onFail });
  cb.current = { onInserted, onFail };

  const insert = async (files: Blob[], at?: { x: number; y: number }) => {
    const list: NewImage[] = [];
    let failed = false;
    for (const f of files) {
      try {
        const p = await prepareImage(f, f instanceof File ? f.name : 'image');
        await store.repo.saveAsset(p.asset);
        imageBitmaps.put(p.asset.id, p.bitmap);
        list.push({ assetId: p.asset.id, w: p.w, h: p.h });
      } catch { failed = true; }
    }
    const e = engine();
    if (list.length && e) { e.insertImages(list, at); cb.current.onInserted(); }
    if (failed) cb.current.onFail();
  };
  const insertRef = useRef(insert);
  insertRef.current = insert;

  /** System clipboard (asks permission where needed); false when it held no image. */
  const pasteSystem = async (at: { x: number; y: number } | null): Promise<void> => {
    try {
      const blobs: Blob[] = [];
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) blobs.push(await item.getType(type));
      }
      if (blobs.length) await insertRef.current(blobs, at ?? undefined);
    } catch { /* not readable here */ }
  };

  useEffect(() => {
    let fallback = 0;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'v' || isField(e.target) || !pane.active()) return;
      // Browsers that fire no paste event outside text fields: paste the internal clipboard.
      window.clearTimeout(fallback);
      fallback = window.setTimeout(() => { if (clipboardItems()) engine()?.paste(); }, 120);
    };
    const onPaste = (e: ClipboardEvent) => {
      // A text editor pasted already (it re-renders, so its target may be detached and no longer look like a field).
      if (editorTookPaste(e) || isField(e.target) || !pane.active()) return;
      window.clearTimeout(fallback);
      const files = [...(e.clipboardData?.files ?? [])].filter(isImageFile);
      e.preventDefault();
      if (files.length) void insertRef.current(files);
      else if (clipboardItems()) engine()?.paste();
    };
    const el = surface.current;
    const onOver = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const onDrop = (e: DragEvent) => {
      const files = [...(e.dataTransfer?.files ?? [])].filter(isImageFile);
      if (!files.length || !el) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      void insertRef.current(files, { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    el?.addEventListener('dragover', onOver);
    el?.addEventListener('drop', onDrop);
    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
      el?.removeEventListener('dragover', onOver);
      el?.removeEventListener('drop', onDrop);
    };
  }, [engine, surface]);

  const picker = (
    <input ref={input} type="file" accept="image/*" multiple hidden
      onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) void insert(fs); }} />
  );
  return { picker, open: () => input.current?.click(), pasteSystem };
}
