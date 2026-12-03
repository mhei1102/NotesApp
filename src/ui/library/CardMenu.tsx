import { useEffect, useState } from 'react';
import type { Folder, Notebook } from '../../model/types';
import type { Repo } from '../../store';
import { MenuItem, Popover, Sheet } from '../common/Overlay';
import { CopyIcon, FolderIcon, StarIcon, TrashIcon } from '../icons';
import { BackupIcon, InfoIcon, LockIcon } from '../navIcons';
import { PaletteIcon } from '../paperIcons';
import { isSealed } from '../lockSession';
import { S } from '../strings';
import { notebookInfo, type NotebookInfo } from './libraryOps';

export type Target = { kind: 'folder'; f: Folder } | { kind: 'notebook'; n: Notebook };
export type PwMode = 'set' | 'change' | 'remove';

export interface CardActions {
  rename(): void; move(): void; look(): void; remove(): void;
  duplicate(n: Notebook): void; favourite(n: Notebook): void; backup(n: Notebook): void;
  info(n: Notebook): void; password(n: Notebook, mode: PwMode): void;
}

export function CardMenu({ t, anchor, onClose, a }: { t: Target; anchor: DOMRect; onClose(): void; a: CardActions }) {
  const run = (fn: () => void) => () => { onClose(); fn(); };
  const sealed = t.kind === 'notebook' && isSealed(t.n);
  return (
    <Popover anchor={anchor} onClose={onClose} label={S.more}>
      <MenuItem label={S.rename} onClick={run(a.rename)} />
      <MenuItem icon={<FolderIcon />} label={S.move} onClick={run(a.move)} />
      <MenuItem icon={<PaletteIcon />} label={t.kind === 'notebook' ? S.cover : S.look} onClick={run(a.look)} />
      {t.kind === 'notebook' && <>
        <MenuItem icon={<CopyIcon />} label={S.duplicate} disabled={sealed} onClick={run(() => a.duplicate(t.n))} />
        <MenuItem icon={<StarIcon filled={t.n.favorite} />} label={t.n.favorite ? S.unfavourite : S.favourite} onClick={run(() => a.favourite(t.n))} />
        <MenuItem icon={<BackupIcon />} label={S.backupOne} disabled={sealed} onClick={run(() => a.backup(t.n))} />
        <MenuItem icon={<InfoIcon />} label={S.info} onClick={run(() => a.info(t.n))} />
        {t.n.lock ? <>
          <MenuItem icon={<LockIcon locked />} label={S.changePassword} onClick={run(() => a.password(t.n, 'change'))} />
          <MenuItem icon={<LockIcon locked={false} />} label={S.removePassword} onClick={run(() => a.password(t.n, 'remove'))} />
        </> : <MenuItem icon={<LockIcon locked />} label={S.setPassword} onClick={run(() => a.password(t.n, 'set'))} />}
      </>}
      <MenuItem icon={<TrashIcon />} label={S.delete} danger onClick={run(a.remove)} />
    </Popover>
  );
}

const longDate = new Intl.DateTimeFormat('zh-HK', { dateStyle: 'medium', timeStyle: 'short' });
const sizeText = (b: number) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : S.megabytes((b / 1048576).toFixed(1)));

export function InfoSheet({ repo, nb, onClose }: { repo: Repo; nb: Notebook; onClose(): void }) {
  const [info, setInfo] = useState<NotebookInfo | null>(null);
  useEffect(() => { void notebookInfo(repo, nb).then(setInfo); }, [repo, nb]);
  const rows: [string, string][] = [
    [S.page, info ? String(info.pages) : '…'],
    [S.created, longDate.format(nb.createdAt)],
    [S.edited, longDate.format(nb.updatedAt)],
    [S.size, info ? sizeText(info.bytes) : '…'],
    [S.defaultPaper, `${S.templates[nb.paper.template] ?? ''} · ${S.paperColors[nb.paper.color] ?? ''}`],
  ];
  return (
    <Sheet onClose={onClose} label={S.info}>
      <h2 className="info-title">{nb.title}</h2>
      <dl className="info-list">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="sheet-actions"><button type="button" className="pill primary" onClick={onClose}>{S.done}</button></div>
    </Sheet>
  );
}
