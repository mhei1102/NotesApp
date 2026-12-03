import { useState } from 'react';
import type { Folder } from '../../model/types';
import { descendants } from '../../store/repo';
import { Sheet } from '../common/Overlay';
import { CheckIcon, FolderIcon } from '../icons';
import { S } from '../strings';

export function RenameSheet({ value, onClose, onSave }: { value: string; onClose(): void; onSave(v: string): void }) {
  const [v, setV] = useState(value);
  return (
    <Sheet onClose={onClose} label={S.rename}>
      <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSave(v.trim()); onClose(); }}>
        <input className="text-field" autoFocus value={v} onChange={(e) => setV(e.target.value)} aria-label={S.name}
          onFocus={(e) => e.currentTarget.select()} />
        <div className="sheet-actions">
          <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
          <button type="submit" className="pill primary">{S.done}</button>
        </div>
      </form>
    </Sheet>
  );
}

/** Folder tree picker. `exclude`: folders being moved (they and their subfolders are not targets). */
export function FolderPicker({ folders, current, exclude = [], onClose, onPick }: {
  folders: Folder[]; current: string | null; exclude?: readonly string[]; onClose(): void; onPick(id: string | null): void;
}) {
  const live = folders.filter((f) => f.trashedAt === undefined);
  const banned = new Set<string>(exclude.flatMap((id) => [id, ...descendants(live, id)]));
  const rows: { f: Folder; depth: number }[] = [];
  const walk = (pid: string | null, depth: number) => {
    live.filter((f) => f.parentId === pid && !banned.has(f.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'))
      .forEach((f) => { rows.push({ f, depth }); walk(f.id, depth + 1); });
  };
  walk(null, 0);
  const row = (id: string | null, name: string, depth: number) => (
    <button key={id ?? 'root'} type="button" className="menu-item" style={{ paddingLeft: 14 + depth * 20 }}
      onClick={() => { onPick(id); onClose(); }}>
      <FolderIcon /><span>{name}</span>{current === id && <CheckIcon />}
    </button>
  );
  return (
    <Sheet onClose={onClose} label={S.move}>
      <div className="picker">
        {row(null, S.rootFolder, 0)}
        {rows.map(({ f, depth }) => row(f.id, f.name, depth + 1))}
      </div>
    </Sheet>
  );
}
