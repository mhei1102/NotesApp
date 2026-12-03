import { useRef, useState } from 'react';
import { imageBitmaps, type Engine } from '../../ink';
import { applyPaperChoice, customOf, fitPage, isBacked, pageSize, type CustomTemplate } from '../../model/paper';
import { makePage, type Page, type PaperColor } from '../../model/types';
import type { Store } from '../../store';
import { Sheet } from '../common/Overlay';
import { PaperColorSwatches, resolveSize, SizePicker, templateSize, type SizePick } from '../common/Swatches';
import { pickChoice, TemplatePicker, type PaperPick } from '../common/TemplatePicker';
import { useCustomTemplates, type CustomTemplates } from '../customTemplates';
import { byName } from '../importPlan';
import { isImageFile, prepareImage } from '../imageImport';
import { NoBgIcon } from '../paperIcons';
import { S } from '../strings';
import { CardsIcon } from '../b12Icons';

export type PagePos = 'before' | 'after' | 'end';
type Open = { kind: 'add'; index: number; pos: PagePos } | { kind: 'paper' | 'size'; indices: number[] };

const pickOf = (page: Page, list: CustomTemplate[]): PaperPick => {
  const custom = customOf(page.paper, list);
  return custom ? { template: 'blank', custom } : { template: page.paper.template };
};
const sizePick = (p: Page): SizePick => ({ id: 'same', landscape: p.w > p.h });

function AddPageSheet({ engine, index, pos: initialPos, customs, onClose }: {
  engine: Engine; index: number; pos: PagePos; customs: CustomTemplates; onClose(): void;
}) {
  const pages = engine.pages();
  const cur = pages[Math.min(index, pages.length - 1)];
  const [pos, setPos] = useState(initialPos);
  const [size, setSize] = useState(() => sizePick(cur));
  const [pick, setPick] = useState(() => pickOf(cur, customs.list));
  const [color, setColor] = useState<PaperColor>(cur.paper.color);
  const dims = resolveSize(size, cur);
  const add = () => {
    const paper = applyPaperChoice({ template: 'blank', color }, pickChoice(pick, color));
    engine.addPageAt(pos === 'before' ? index : pos === 'after' ? index + 1 : pages.length, { ...dims, paper });
    onClose();
  };
  return (
    <Sheet onClose={onClose} label={S.addPages}>
      <div className="segmented" role="tablist">
        {(['before', 'after', 'end'] as const).map((p) => (
          <button key={p} type="button" role="tab" aria-selected={pos === p} onClick={() => setPos(p)}>{S.pagePos[p]}</button>
        ))}
      </div>
      <div className="new-options">
        <SizePicker value={size} onChange={setSize} current={cur} />
        <TemplatePicker value={pick} color={color} size={dims} customs={customs}
            onPick={(p) => { setPick(p); if (p.custom) setSize(templateSize(p.custom)); }} />
        <PaperColorSwatches value={color} onChange={setColor} />
      </div>
      <div className="sheet-actions">
        <button type="button" className="pill" aria-label={S.flashcard} onClick={() => {
          engine.addPageAt(pos === 'before' ? index : pos === 'after' ? index + 1 : pages.length, { ...pageSize('tablet', true), paper: { template: 'flashcard', color } });
          onClose();
        }}><CardsIcon /><span>{S.flashcard}</span></button>
        <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
        <button type="button" className="pill primary" onClick={add}>{S.addPage}</button>
      </div>
    </Sheet>
  );
}

/** Template / colour of one or more pages; every tap applies at once (one undo step each). */
function PaperSheet({ engine, indices, customs, onClose }: { engine: Engine; indices: number[]; customs: CustomTemplates; onClose(): void }) {
  const first = engine.pages()[indices[0]];
  const [pick, setPick] = useState(() => pickOf(first, customs.list));
  const [color, setColor] = useState<PaperColor>(first.paper.color);
  const backed = indices.some((i) => { const p = engine.pages()[i]; return p && isBacked(p.paper); });
  return (
    <Sheet onClose={onClose} label={S.changePaper}>
      <div className="new-options">
        <TemplatePicker value={pick} color={color} size={first} customs={customs}
          onPick={(p) => { setPick(p); engine.setPapers(indices, (old) => applyPaperChoice(old, pickChoice(p, old.color))); }} />
        <PaperColorSwatches value={color} onChange={(c) => { setColor(c); engine.setPapers(indices, (old) => ({ ...old, color: c })); }} />
        {backed && (
          <button type="button" className="menu-item import-row" onClick={() => { engine.setPapers(indices, (old) => applyPaperChoice(old, { kind: 'removeBg' })); onClose(); }}>
            <NoBgIcon /><span>{S.removeBg}</span>
          </button>
        )}
      </div>
      <div className="sheet-actions">
        <button type="button" className="pill primary" onClick={onClose}>{S.done}</button>
      </div>
    </Sheet>
  );
}

function SizeSheet({ engine, indices, onClose }: { engine: Engine; indices: number[]; onClose(): void }) {
  const first = engine.pages()[indices[0]];
  const [size, setSize] = useState(() => sizePick(first));
  return (
    <Sheet onClose={onClose} label={S.pageSize}>
      <SizePicker value={size} onChange={setSize} current={first} />
      <div className="sheet-actions">
        <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
        <button type="button" className="pill primary"
          onClick={() => { const d = resolveSize(size, first); engine.resizePages(indices, d.w, d.h); onClose(); }}>{S.apply}</button>
      </div>
    </Sheet>
  );
}

/**
 * The page sheets (add / paper / size) and the image-as-page and camera inputs of an open
 * notebook. Render `node`; `open()` shows a sheet, `image(at)` / `scan(at)` insert after page `at`.
 */
export function usePageSheets(engine: () => Engine | null, store: Store, onFail: () => void) {
  const customs = useCustomTemplates(store.repo);
  const [open, setOpen] = useState<Open | null>(null);
  const at = useRef(0);
  const files = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const close = () => setOpen(null);

  const imagePages = async (list: File[]) => {
    const e = engine();
    if (!e) return;
    const pages: Page[] = [];
    for (const f of list.filter(isImageFile).sort(byName)) {
      try {
        const p = await prepareImage(f, f.name || 'scan');
        await store.repo.saveAsset(p.asset);
        imageBitmaps.put(p.asset.id, p.bitmap);
        const { w, h } = fitPage(p.w, p.h);
        pages.push(makePage(e.pages()[0].notebookId, w, h, { template: 'blank', color: 'white', image: { assetId: p.asset.id } }));
      } catch { onFail(); }
    }
    if (pages.length) e.insertPagesAfter(at.current, pages);
  };
  const onFiles = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const fs = [...(ev.target.files ?? [])];
    ev.target.value = '';
    if (fs.length) void imagePages(fs);
  };

  const e = engine();
  const node = <>
    <input ref={files} type="file" accept="image/*" multiple hidden onChange={onFiles} />
    <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onFiles} />
    {e && open?.kind === 'add' && <AddPageSheet engine={e} index={open.index} pos={open.pos} customs={customs} onClose={close} />}
    {e && open?.kind === 'paper' && <PaperSheet engine={e} indices={open.indices} customs={customs} onClose={close} />}
    {e && open?.kind === 'size' && <SizeSheet engine={e} indices={open.indices} onClose={close} />}
    {customs.node}
  </>;
  return {
    node,
    addPage: (index: number, pos: PagePos) => setOpen({ kind: 'add', index, pos }),
    paper: (indices: number[]) => indices.length && setOpen({ kind: 'paper', indices }),
    size: (indices: number[]) => indices.length && setOpen({ kind: 'size', indices }),
    image: (after: number) => { at.current = after; files.current?.click(); },
    scan: (after: number) => { at.current = after; camera.current?.click(); },
  };
}
export type PageSheets = ReturnType<typeof usePageSheets>;
