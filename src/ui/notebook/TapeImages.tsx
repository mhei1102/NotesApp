/** Custom tape patterns: pick one, add one from an image file, delete the selected one. */
import { useEffect, useRef, useState } from 'react';
import { newId } from '../../model/types';
import type { Repo } from '../../store';
import type { TapePatternRec } from '../../store/elements';
import { PlusIcon, TrashIcon } from '../icons';
import { S } from '../strings';

const MAX_SIDE = 512;

/** Image file → PNG blob no larger than 512 px on its long side (tapes never need more). */
async function shrink(file: File): Promise<Blob> {
  const b = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height);
  b.close();
  return new Promise((res, rej) => c.toBlob((x) => (x ? res(x) : rej(new Error('toBlob failed'))), 'image/png'));
}

export function TapeImages({ repo, value, onPick, onFail }: { repo: Repo; value: string | undefined; onPick(assetId: string | undefined): void; onFail(): void }) {
  const [list, setList] = useState<{ rec: TapePatternRec; url: string }[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const load = () => repo.tapePatterns().then(async (ps) => {
    const out = await Promise.all(ps.map(async (rec) => { const a = await repo.asset(rec.assetId); return a ? { rec, url: URL.createObjectURL(a.blob) } : null; }));
    setList((old) => { old.forEach((x) => URL.revokeObjectURL(x.url)); return out.filter((x): x is { rec: TapePatternRec; url: string } => !!x); });
  });
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [repo]);

  const add = async (file: File) => {
    try {
      const blob = await shrink(file);
      const id = newId(), now = Date.now();
      await repo.saveAsset({ id, kind: 'image', blob, name: file.name, bytes: blob.size, createdAt: now });
      await repo.addTapePattern({ id: newId(), assetId: id, createdAt: now });
      await load();
      onPick(id);
    } catch { onFail(); }
  };
  const remove = async () => {
    const rec = list.find((x) => x.rec.assetId === value)?.rec;
    if (!rec) return;
    onPick(undefined);
    await repo.removeTapePattern(rec.id);
    await load();
  };

  return (
    <div className="group tape-imgs" role="group" aria-label={S.tapeImage}>
      {list.map(({ rec, url }) => (
        <button key={rec.id} type="button" className="tape-img" aria-label={S.tapeImage} aria-pressed={value === rec.assetId}
          style={{ backgroundImage: `url(${url})` }} onClick={() => onPick(value === rec.assetId ? undefined : rec.assetId)} />
      ))}
      <button type="button" className="btn" aria-label={S.addTapeImage} onClick={() => input.current?.click()}><PlusIcon /></button>
      {value && <button type="button" className="btn" aria-label={S.deleteTapeImage} onClick={() => void remove()}><TrashIcon /></button>}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f); }} />
    </div>
  );
}
