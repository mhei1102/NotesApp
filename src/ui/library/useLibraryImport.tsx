import { useState } from 'react';
import { COVER_COLORS, fitPage } from '../../model/paper';
import type { Item, Paper } from '../../model/types';
import type { Repo } from '../../store';
import { MenuItem, Sheet } from '../common/Overlay';
import { Progress } from '../common/Progress';
import { DocImportIcon, NotebookIcon } from '../icons';
import { prepareImage } from '../imageImport';
import { groupPdfs, splitFiles, titleOf } from '../importPlan';
import { usePdfImport } from '../pdfFlows';
import { S } from '../strings';

type Spec = { w: number; h: number; paper: Paper; items?: Item[] };
type State = { pick: File[] } | { busy: number } | { error: string } | null;
const color = () => COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)];

/**
 * Library import of any mix of files (picker or drop): images -> one notebook (one page each, name
 * order); PDFs -> one notebook each, or merged (asked when several).
 * Unsupported files are named in an error.
 */
export function useLibraryImport(repo: Repo, folderId: string | null, refresh: () => Promise<void>) {
  const [state, setState] = useState<State>(null);
  const pdf = usePdfImport();

  const create = (title: string, pages: Spec[]) =>
    repo.createNotebookFromPages({ title: title || S.untitled, folderId, coverColor: color() }, pages);

  const images = async (files: File[], before: string[]) => {
    setState({ busy: 0 });
    const pages: Spec[] = [];
    const failed: string[] = [...before];
    for (let i = 0; i < files.length; i++) {
      try {
        const p = await prepareImage(files[i], files[i].name);
        p.bitmap.close();
        await repo.saveAsset(p.asset);
        pages.push({ ...fitPage(p.w, p.h), paper: { template: 'blank', color: 'white', image: { assetId: p.asset.id } } });
      } catch { failed.push(S.fileFailed(files[i].name)); }
      setState({ busy: (i + 1) / files.length });
    }
    if (pages.length) await create(titleOf(files[0].name), pages);
    await refresh();
    setState(failed.length ? { error: failed.join('\n') } : null);
  };

  const pdfs = async (files: File[], merge: boolean) => {
    setState(null);
    const groups = groupPdfs(files, merge);
    const order = groups.flatMap((g) => g.files);
    const acc = new Map(groups.map((g) => [g, [] as Spec[]]));
    await pdf.run(order, async ({ asset, pages }, file) => {
      await repo.saveAsset(asset);
      const g = groups.find((x) => x.files.includes(file))!;
      acc.get(g)!.push(...pages);
      if (g.files[g.files.length - 1] === file) { await create(g.title, acc.get(g)!); await refresh(); }
    });
  };

  const run = (files: File[]) => {
    const s = splitFiles(files);
    const bad = s.other.length ? [S.unsupported(s.other.map((f) => f.name).join('、'))] : [];
    if (bad.length && !s.image.length) setState({ error: bad[0] });
    if (s.image.length) void images(s.image, bad);
    if (s.pdf.length > 1) setState({ pick: s.pdf });
    else if (s.pdf.length) void pdfs(s.pdf, false);
  };

  const sheet = <>
    {state && 'pick' in state && (
      <Sheet onClose={() => setState(null)} label={S.pdfHow(state.pick.length)}>
        <p className="sheet-note">{S.pdfHow(state.pick.length)}</p>
        <MenuItem icon={<DocImportIcon />} label={S.pdfSeparate} onClick={() => void pdfs(state.pick, false)} />
        <MenuItem icon={<NotebookIcon />} label={S.pdfMerge} onClick={() => void pdfs(state.pick, true)} />
      </Sheet>
    )}
    {state && 'busy' in state && (
      <Sheet onClose={() => undefined} label={S.importing}>
        <p className="sheet-note">{S.importing}…</p><Progress value={state.busy} label={S.importing} />
      </Sheet>
    )}
    {state && 'error' in state && (
      <Sheet onClose={() => setState(null)} label={S.importing}>
        <p className="confirm-text pre-line">{state.error}</p>
        <div className="sheet-actions"><button type="button" className="pill primary" onClick={() => setState(null)}>{S.ok}</button></div>
      </Sheet>
    )}
    {pdf.sheet}
  </>;
  return { run, sheet };
}
