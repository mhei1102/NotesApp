import { CopyIcon, FolderIcon, StarIcon, TrashIcon } from '../icons';
import { BackupIcon, SelectIcon } from '../navIcons';
import { S } from '../strings';

export interface BulkActions { move(): void; favourite(): void; duplicate(): void; backup(): void; trash(): void; all(): void; done(): void }

/** Floating bar while picking several library items. */
export function SelectBar({ count, notebooks, a }: { count: number; notebooks: number; a: BulkActions }) {
  const none = count === 0;
  const btn = (label: string, icon: React.ReactNode, fn: () => void, disabled = none, danger = false) => (
    <button type="button" className={danger ? 'btn danger-btn' : 'btn'} aria-label={label} title={label} disabled={disabled} onClick={fn}>{icon}</button>
  );
  return (
    <div className="select-bar" role="toolbar" aria-label={S.selectedN(count)}>
      <span className="select-count" aria-live="polite">{S.selectedN(count)}</span>
      {btn(S.selectAll, <SelectIcon />, a.all, false)}
      {btn(S.move, <FolderIcon />, a.move)}
      {btn(S.favourite, <StarIcon />, a.favourite, notebooks === 0)}
      {btn(S.duplicate, <CopyIcon />, a.duplicate)}
      {btn(S.backupOne, <BackupIcon />, a.backup)}
      {btn(S.delete, <TrashIcon />, a.trash, none, true)}
      <button type="button" className="pill primary" onClick={a.done}>{S.done}</button>
    </div>
  );
}
