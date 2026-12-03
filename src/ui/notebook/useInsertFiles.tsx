import { useEffect, useRef, type RefObject } from 'react';
import type { Engine } from '../../ink';
import { makePage } from '../../model/types';
import type { Store } from '../../store';
import { splitFiles } from '../importPlan';
import { usePdfImport, usePdfPicker } from '../pdfFlows';
import { S } from '../strings';

/**
 * PDF pages into an open notebook after a page (picker, or files dropped on the page). Several
 * PDFs go in name order, each after the previous one's pages. Dropped files that are neither PDF
 * nor image (images are placed on the page by useImages) get a notice naming them.
 */
export function useInsertFiles(engine: () => Engine | null, store: Store, current: () => number,
  surface: RefObject<HTMLElement | null>, notice: (text: string) => void) {
  const pdfImport = usePdfImport();
  const at = useRef(0);
  const insert = (files: File[], after: number) => {
    const e = engine();
    if (!e) return;
    let pos = after;
    const nbId = e.pages()[0].notebookId;
    void pdfImport.run(splitFiles(files).pdf, async ({ asset, pages: specs }) => {
      await store.repo.saveAsset(asset);
      engine()?.insertPagesAfter(pos, specs.map((sp) => makePage(nbId, sp.w, sp.h, sp.paper)));
      pos += specs.length;
    });
  };
  const picker = usePdfPicker((files) => insert(files, at.current));
  const live = useRef({ insert, current, notice });
  live.current = { insert, current, notice };

  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const onDrop = (ev: DragEvent) => {
      const s = splitFiles([...(ev.dataTransfer?.files ?? [])]);
      const other = s.other;
      if (!s.pdf.length && !other.length) return;
      ev.preventDefault();
      const l = live.current;
      if (other.length) l.notice(S.unsupported(other.map((f) => f.name).join('、')));
      if (s.pdf.length) l.insert(s.pdf, l.current());
    };
    el.addEventListener('drop', onDrop);
    return () => el.removeEventListener('drop', onDrop);
  }, [surface]);

  return {
    open: (after: number) => { at.current = after; picker.open(); },
    node: <>{picker.input}{pdfImport.sheet}</>,
  };
}
