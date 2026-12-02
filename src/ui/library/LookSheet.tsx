import { useState } from 'react';
import { FOLDER_COLORS, FOLDER_ICONS } from '../../model/paper';
import type { Repo } from '../../store';
import { CoverPicker, type CoverValue } from '../common/Cover';
import { Sheet } from '../common/Overlay';
import { ColorDots, Row } from '../common/Swatches';
import { FolderGlyph } from '../paperIcons';
import { S } from '../strings';
import type { Target } from './Library';

/** Notebook cover (design + colour) or folder look (colour + icon); saved on every change. */
export function LookSheet({ t, repo, onClose, onSaved }: { t: Target; repo: Repo; onClose(): void; onSaved(): void }) {
  const [cover, setCover] = useState<CoverValue>(() => (t.kind === 'notebook' ? { color: t.n.cover.color, design: t.n.cover.design } : { color: '', design: '' }));
  const [look, setLook] = useState(() => (t.kind === 'folder' ? { color: t.f.color ?? FOLDER_COLORS[0], icon: t.f.icon ?? 'none' } : { color: '', icon: '' }));
  const save = (p: Promise<void>) => void p.then(onSaved);
  return (
    <Sheet onClose={onClose} label={t.kind === 'notebook' ? S.cover : S.look}>
      {t.kind === 'notebook' ? (
        <CoverPicker value={cover} onChange={(v) => { setCover(v); save(repo.updateNotebook(t.n.id, { cover: v.design ? { color: v.color, design: v.design } : { color: v.color } })); }} />
      ) : (
        <div className="new-options">
          <ColorDots colors={FOLDER_COLORS} value={look.color} label={S.folderColor}
            onChange={(color) => { setLook((l) => ({ ...l, color })); save(repo.updateFolder(t.f.id, { color })); }} />
          <Row label={S.folderIcon}>
            {FOLDER_ICONS.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={look.icon === id} aria-label={S.folderIcons[id]}
                className="tile icon-tile" onClick={() => { setLook((l) => ({ ...l, icon: id })); save(repo.updateFolder(t.f.id, { icon: id })); }}>
                {id === 'none' ? <span className="icon-none" /> : <FolderGlyph id={id} />}
              </button>
            ))}
          </Row>
        </div>
      )}
      <div className="sheet-actions">
        <button type="button" className="pill primary" onClick={onClose}>{S.done}</button>
      </div>
    </Sheet>
  );
}
