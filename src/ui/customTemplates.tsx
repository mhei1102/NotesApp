import { useCallback, useEffect, useRef, useState } from 'react';
import { imageBitmaps } from '../ink';
import { fitPage, type CustomTemplate } from '../model/paper';
import { newId, type Page, type Paper } from '../model/types';
import { readPdfFile, titleFromFileName, type PdfPageSpec } from '../pdf/import';
import type { Repo } from '../store';
import { Sheet } from './common/Overlay';
import { isImageFile, prepareImage } from './imageImport';
import { isPdfFile } from './pdfFlows';
import { S } from './strings';
import { usePageThumb } from './thumbs';

export const customPaper = (t: CustomTemplate): Paper => (t.kind === 'pdf'
  ? { template: 'blank', color: 'white', pdf: { assetId: t.assetId, pageIndex: t.pageIndex ?? 0 } }
  : { template: 'blank', color: 'white', image: { assetId: t.assetId } });

/** A throw-away page for thumbnails of a background (custom template, PDF page choice). */
export const previewPage = (id: string, w: number, h: number, paper: Paper): Page =>
  ({ id: `preview:${id}`, notebookId: '', w, h, paper, items: [], updatedAt: 0 });

export function PreviewImg({ page, width = 88 }: { page: Page; width?: number }) {
  const url = usePageThumb(page, width * 2);
  return (
    <span className="paper-preview" style={{ width, height: Math.round((width * page.h) / page.w) }}>
      {url && <img src={url} alt="" draggable={false} />}
    </span>
  );
}

type Choose = { name: string; assetId: string; pages: PdfPageSpec[] };

/** List + add (PDF page or image file) / rename / delete of custom templates. Render `node`. */
export function useCustomTemplates(repo: Repo) {
  const [list, setList] = useState<CustomTemplate[]>([]);
  const [choose, setChoose] = useState<Choose | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const added = useRef<((t: CustomTemplate) => void) | null>(null);
  const reload = useCallback(() => void repo.customTemplates().then(setList), [repo]);
  useEffect(reload, [reload]);

  const save = async (t: CustomTemplate) => {
    await repo.addCustomTemplate(t);
    reload();
    added.current?.(t);
  };
  const fromPdf = (c: Choose, i: number) => {
    setChoose(null);
    const p = c.pages[i];
    void save({ id: newId(), name: c.name, assetId: c.assetId, kind: 'pdf', pageIndex: i, w: p.w, h: p.h });
  };
  const add = async (file: File) => {
    try {
      if (isPdfFile(file)) {
        const { asset, pages } = await readPdfFile(file);
        await repo.saveAsset(asset);
        const c = { name: titleFromFileName(file.name) || S.addTemplate, assetId: asset.id, pages };
        if (pages.length > 1) setChoose(c); else fromPdf(c, 0);
      } else if (isImageFile(file)) {
        const p = await prepareImage(file, file.name);
        await repo.saveAsset(p.asset);
        imageBitmaps.put(p.asset.id, p.bitmap);
        const size = fitPage(p.w, p.h);
        await save({ id: newId(), name: file.name.replace(/\.[^.]+$/, '') || S.addTemplate, assetId: p.asset.id, kind: 'image', ...size });
      }
    } catch { /* unreadable file: nothing added */ }
  };

  const node = <>
    <input ref={input} type="file" accept="application/pdf,image/*" hidden
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f); }} />
    {choose && (
      <Sheet onClose={() => setChoose(null)} label={S.choosePage}>
        <div className="tpl-grid">
          {choose.pages.map((p, i) => (
            <button key={i} type="button" className="tile tpl-tile" aria-label={S.pageN(i + 1)} onClick={() => fromPdf(choose, i)}>
              <PreviewImg page={previewPage(`${choose.assetId}:${i}`, p.w, p.h, p.paper)} width={64} />
              <small>{i + 1}</small>
            </button>
          ))}
        </div>
      </Sheet>
    )}
  </>;

  return {
    list,
    node,
    /** Opens the file picker; `then` gets the new template (to select it). */
    open(then?: (t: CustomTemplate) => void) { added.current = then ?? null; input.current?.click(); },
    rename: (id: string, name: string) => void repo.renameCustomTemplate(id, name).then(reload),
    remove: (id: string) => void repo.deleteCustomTemplate(id).then(reload),
  };
}
export type CustomTemplates = ReturnType<typeof useCustomTemplates>;
