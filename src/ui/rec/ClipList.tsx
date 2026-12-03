/** Clip list (one notebook, or every notebook from settings): rename, play, export, delete. */
import { useEffect, useRef, useState } from 'react';
import type { Clip } from '../../model/media';
import type { Repo } from '../../store';
import { clipSizes, deleteClip, extFor, listClips, renameClip } from '../../store/clips';
import { fmtTime } from '../../timer/timer';
import { Confirm, Sheet } from '../common/Overlay';
import { PauseIcon, PlayIcon } from '../b12Icons';
import { ShareIcon, TrashIcon } from '../icons';
import { shortDate } from '../library/Cards';
import { deliver, safeFileName } from '../share';
import { S } from '../strings';

const mb = (b: number) => S.megabytes((b / 1048576).toFixed(b < 10485760 ? 1 : 0));

function NameField({ clip, onRename }: { clip: Clip; onRename(n: string): void }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(clip.name);
  if (!edit) return <button type="button" className="clip-name" aria-label={S.renameClip(clip.name)} onClick={() => setEdit(true)}>{clip.name}</button>;
  const done = () => { setEdit(false); if (v.trim() && v.trim() !== clip.name) onRename(v.trim()); };
  return <input className="text-field clip-input" autoFocus value={v} aria-label={S.rename} onChange={(e) => setV(e.target.value)}
    onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') { setV(clip.name); setEdit(false); } }} />;
}

export function ClipList({ repo, notebookId, names, playing, onPlay, onClose, rev = 0 }: {
  repo: Repo; notebookId?: string; names?: Map<string, string>; playing?: string | null;
  onPlay?(c: Clip): void; onClose(): void; rev?: number;
}) {
  const [clips, setClips] = useState<Clip[] | null>(null);
  const [sizes, setSizes] = useState<Map<string, number>>(new Map());
  const [confirm, setConfirm] = useState<Clip | null>(null);
  const [own, setOwn] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [n, setN] = useState(0);
  const reload = () => setN((x) => x + 1);

  useEffect(() => {
    let alive = true;
    void listClips(repo.b, notebookId).then(async (cs) => {
      const sz = await clipSizes(repo.b, cs);
      if (alive) { setClips(cs); setSizes(sz); }
    });
    return () => { alive = false; };
  }, [repo, notebookId, n, rev]);
  useEffect(() => () => { audio.current?.pause(); }, []);

  // Without a notebook player (settings), play right here.
  const playHere = async (c: Clip) => {
    audio.current?.pause();
    if (own === c.id) { setOwn(null); return; }
    const a = await repo.asset(c.assetId);
    if (!a) return;
    const el = new Audio(URL.createObjectURL(a.blob));
    el.onended = () => setOwn(null);
    audio.current = el;
    setOwn(c.id);
    void el.play().catch(() => setOwn(null));
  };
  const share = async (c: Clip) => {
    const a = await repo.asset(c.assetId);
    if (a) await deliver(new File([a.blob], safeFileName(c.name, extFor(c.mime)), { type: c.mime || a.blob.type }));
  };
  const total = [...sizes.values()].reduce((s, x) => s + x, 0);
  const cur = onPlay ? playing : own;

  return (
    <Sheet onClose={onClose} label={notebookId ? S.recordings : S.allRecordings}>
      <div className="clip-head"><h2>{notebookId ? S.recordings : S.allRecordings}</h2>{clips && clips.length > 0 && <span className="set-value">{mb(total)}</span>}</div>
      {clips && clips.length === 0 && <p className="sheet-note">{S.noClips}</p>}
      <ul className="clip-list">
        {clips?.map((c) => (
          <li key={c.id} className="clip-row">
            <button type="button" className="btn" aria-label={cur === c.id ? S.pausePlay : S.play}
              onClick={() => (onPlay ? onPlay(c) : void playHere(c))}>{cur === c.id ? <PauseIcon /> : <PlayIcon />}</button>
            <div className="clip-text">
              <NameField clip={c} onRename={(name) => void renameClip(repo.b, c.id, name).then(reload)} />
              <span className="clip-meta">{[names?.get(c.notebookId), shortDate(c.startedAt), fmtTime(c.durationMs, false), mb(sizes.get(c.id) ?? 0)].filter(Boolean).join(' · ')}</span>
            </div>
            <button type="button" className="btn" aria-label={S.export} onClick={() => void share(c)}><ShareIcon /></button>
            <button type="button" className="btn" aria-label={S.delete} onClick={() => setConfirm(c)}><TrashIcon /></button>
          </li>
        ))}
      </ul>
      <div className="sheet-actions"><button type="button" className="pill primary" onClick={onClose}>{S.done}</button></div>
      {confirm && (
        <Confirm text={S.deleteClipQ(confirm.name)} action={S.delete} onClose={() => setConfirm(null)}
          onConfirm={() => void deleteClip(repo.b, confirm.id).then(() => repo.purgeAssets()).then(reload)} />
      )}
    </Sheet>
  );
}
