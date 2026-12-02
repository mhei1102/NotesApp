import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { clampCrop, cropOf, fullFrame, type Crop, type Engine, type ImageItem } from '../../ink';
import { loadAsset } from '../../pdf/docs';
import { CheckIcon } from '../icons';
import { S } from '../strings';

/** Edges moved by each handle: [left, top, right, bottom]. */
const HANDLES: { id: string; e: [number, number, number, number]; at: [number, number] }[] = [
  { id: 'nw', e: [1, 1, 0, 0], at: [0, 0] }, { id: 'n', e: [0, 1, 0, 0], at: [0.5, 0] },
  { id: 'ne', e: [0, 1, 1, 0], at: [1, 0] }, { id: 'e', e: [0, 0, 1, 0], at: [1, 0.5] },
  { id: 'se', e: [0, 0, 1, 1], at: [1, 1] }, { id: 's', e: [0, 0, 0, 1], at: [0.5, 1] },
  { id: 'sw', e: [1, 0, 0, 1], at: [0, 1] }, { id: 'w', e: [1, 0, 0, 0], at: [0, 0.5] },
];

/** Crop mode for one image: whole source dimmed, the kept part bright, handles on its edges. */
export function CropOverlay({ engine, id, onDone }: { engine: Engine; id: string; onDone(): void }) {
  const found = engine.findItem(id);
  const item = found?.item.type === 'image' ? found.item : null;
  if (!item || !found) return null;
  return <Crop engine={engine} item={item} pageId={found.pageId} onDone={onDone} />;
}

function Crop({ engine, item, pageId, onDone }: { engine: Engine; item: ImageItem; pageId: string; onDone(): void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [crop, setCrop] = useState<Crop>(cropOf(item));
  const [url, setUrl] = useState<string>();
  const ff = fullFrame(item);

  useEffect(() => {
    let alive = true, u = '';
    void loadAsset(item.assetId).then((b) => { if (b && alive) { u = URL.createObjectURL(b); setUrl(u); } });
    engine.setHidden(item.id);
    return () => { alive = false; if (u) URL.revokeObjectURL(u); engine.setHidden(null); };
  }, [engine, item]);

  const place = () => {
    const el = wrap.current, ps = engine.pageScreen(pageId);
    if (!el || !ps) return;
    el.style.transform = `translate(${ps.x + item.x * ps.scale}px, ${ps.y + item.y * ps.scale}px) rotate(${item.rotation}rad) scale(${ps.scale})`;
    el.style.setProperty('--k', String(ps.scale));
  };
  useLayoutEffect(place);
  useEffect(() => engine.subscribeView(place));

  const drag = (edges: [number, number, number, number]) => (e: RPointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const x0 = e.clientX, y0 = e.clientY, c0 = crop;
    const cs = Math.cos(item.rotation), sn = Math.sin(item.rotation);
    const move = (ev: PointerEvent) => {
      const k = engine.pageScreen(pageId)?.scale ?? 1;
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      const fx = (dx * cs + dy * sn) / k / ff.fw, fy = (-dx * sn + dy * cs) / k / ff.fh;
      let l = c0.x, t = c0.y, r = c0.x + c0.w, b = c0.y + c0.h;
      if (edges[0]) l = Math.min(r - 0.02, Math.max(0, l + fx));
      if (edges[1]) t = Math.min(b - 0.02, Math.max(0, t + fy));
      if (edges[2]) r = Math.max(l + 0.02, Math.min(1, r + fx));
      if (edges[3]) b = Math.max(t + 0.02, Math.min(1, b + fy));
      setCrop(clampCrop({ x: l, y: t, w: r - l, h: b - t }));
    };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  // Local frame of the item: the full source sits at (ox, oy) with size fw x fh.
  const win = { left: ff.ox + crop.x * ff.fw, top: ff.oy + crop.y * ff.fh, width: crop.w * ff.fw, height: crop.h * ff.fh };
  return (
    <div className="crop-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) e.preventDefault(); }}>
      <div ref={wrap} className="crop-frame">
        {url && <img className="crop-full" src={url} alt="" style={{ left: ff.ox, top: ff.oy, width: ff.fw, height: ff.fh }} />}
        <div className="crop-window" style={win}>
          <div className="crop-clip">
            {url && <img src={url} alt="" style={{ left: ff.ox - win.left, top: ff.oy - win.top, width: ff.fw, height: ff.fh }} />}
          </div>
          {HANDLES.map((h) => (
            <span key={h.id} className={`crop-handle ${h.id}`} style={{ left: `${h.at[0] * 100}%`, top: `${h.at[1] * 100}%` }}
              onPointerDown={drag(h.e)} />
          ))}
        </div>
      </div>
      <div className="crop-bar">
        <button type="button" className="pill" onClick={onDone}>{S.cancel}</button>
        <button type="button" className="pill primary" aria-label={S.cropDone}
          onClick={() => { engine.cropImage(item.id, crop); onDone(); }}><CheckIcon /> {S.done}</button>
      </div>
    </div>
  );
}
