/**
 * Elements library: built-in sets, the user's own sets and the last 16 used. Tap places an element in
 * the middle of the view; dragging a tile onto the page drops it there. Long-press a saved element to
 * delete it or move it to another set. Bottom sheet on narrow screens, side panel on wide ones.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { drawElement, type Engine, type Item } from '../../ink';
import { BUILTIN, builtinElement, useRecent } from '../../elements';
import { RECENT_KEY, type ElementCollection, type ElementRef } from '../../model/elements';
import { newId } from '../../model/types';
import type { Repo } from '../../store';
import { deleteCollection, moveElement, newCollection, removeElement, renameCollection, reorderCollections, sortedCollections } from '../../store/elements';
import { CloseIcon } from '../navIcons';
import { S } from '../strings';

interface Tile { ref: ElementRef; items: Item[]; thumb?: string }

function Thumb({ t }: { t: Tile }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || t.thumb) return;
    const k = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = Math.round(64 * k);
    drawElement(c, t.items, 6 * k);
  }, [t]);
  return t.thumb ? <img src={t.thumb} alt="" draggable={false} /> : <canvas ref={ref} />;
}

function resolve(ref: ElementRef, sets: ElementCollection[]): Tile | null {
  if (ref.startsWith('b:')) { const d = builtinElement(ref.slice(2)); return d ? { ref, items: d.items } : null; }
  const [cid, eid] = ref.slice(2).split('/');
  const e = sets.find((c) => c.id === cid)?.elements.find((x) => x.id === eid);
  return e ? { ref, items: e.items, thumb: e.thumb } : null;
}

export function ElementsPanel({ engine, repo, onClose, sets, setSets }: {
  engine: Engine; repo: Repo; onClose(): void; sets: ElementCollection[]; setSets(fn: (s: ElementCollection[]) => ElementCollection[]): void;
}) {
  const [tab, setTab] = useState<string>('notes');
  const [recent, setRecent] = useState<ElementRef[]>([]);
  const [menu, setMenu] = useState<{ ref: ElementRef; x: number; y: number } | null>(null);
  const [naming, setNaming] = useState(false);
  const drag = useRef<{ tile: Tile; x0: number; y0: number; moved: boolean; timer: number; ghost?: HTMLElement } | null>(null);
  useEffect(() => { void repo.meta<ElementRef[]>(RECENT_KEY).then((r) => setRecent(Array.isArray(r) ? r : [])); }, [repo]);

  const live = sortedCollections(sets);
  const user = live.find((c) => c.id === tab);
  const tiles: Tile[] = tab === 'recent' ? recent.map((r) => resolve(r, live)).filter((t): t is Tile => !!t)
    : user ? user.elements.map((e) => ({ ref: `u:${user.id}/${e.id}`, items: e.items, thumb: e.thumb }))
      : (BUILTIN.find((b) => b.id === tab)?.elements ?? []).map((d) => ({ ref: `b:${d.id}`, items: d.items }));

  const save = (list: ElementCollection[]) => { setSets((prev) => prev.map((c) => list.find((x) => x.id === c.id) ?? c).concat(list.filter((x) => !prev.some((c) => c.id === x.id)))); void repo.saveCollections(list); };
  const used = (ref: ElementRef) => { const r = useRecent(recent, ref); setRecent(r); void repo.setMeta(RECENT_KEY, r); };
  const place = (t: Tile, at?: { x: number; y: number }) => { engine.placeItems(t.items, at ?? null); used(t.ref); };

  const surfacePoint = (cx: number, cy: number) => {
    const s = document.querySelector('.surface')?.getBoundingClientRect();
    return s && cx >= s.left && cx <= s.right && cy >= s.top && cy <= s.bottom ? { x: cx - s.left, y: cy - s.top } : null;
  };
  const down = (t: Tile, e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const timer = t.ref.startsWith('u:') ? window.setTimeout(() => { const d = drag.current; if (d && !d.moved) { drag.current = null; setMenu({ ref: t.ref, x: e.clientX, y: e.clientY }); } }, 550) : 0;
    drag.current = { tile: t, x0: e.clientX, y0: e.clientY, moved: false, timer };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) {
      d.moved = true; window.clearTimeout(d.timer);
      d.ghost = (e.currentTarget as HTMLElement).cloneNode(true) as HTMLElement;
      d.ghost.className = 'el-ghost';
      document.body.append(d.ghost);
    }
    if (d.ghost) d.ghost.style.transform = `translate(${e.clientX - 32}px, ${e.clientY - 32}px)`;
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    window.clearTimeout(d.timer);
    d.ghost?.remove();
    if (!d.moved) { place(d.tile); return; }
    const at = surfacePoint(e.clientX, e.clientY);
    if (at) place(d.tile, at);
  };

  const addSet = () => {
    const c = newCollection(newId(), S.mySet, sets, Date.now());
    save([c]); setTab(c.id); setNaming(true);
  };
  const shiftSet = (d: number) => {
    const k = live.findIndex((c) => c.id === tab);
    if (k < 0 || k + d < 0 || k + d >= live.length) return;
    save(reorderCollections(sets, tab, k + d, Date.now()));
  };
  const menuSet = menu ? live.find((c) => menu.ref.startsWith(`u:${c.id}/`)) : undefined;
  const menuId = menu?.ref.split('/')[1];

  return (
    <div className="el-panel" role="dialog" aria-label={S.elements}>
      <div className="el-tabs" role="tablist">
        {(['recent', ...BUILTIN.map((b) => b.id)] as string[]).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{S.elementSets[id]}</button>
        ))}
        {live.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={tab === c.id} onClick={() => setTab(c.id)}>{c.name}</button>
        ))}
        <button type="button" className="el-add" aria-label={S.newSet} onClick={addSet}>+</button>
        <button type="button" className="el-close" aria-label={S.close} onClick={onClose}><CloseIcon /></button>
      </div>
      {user && (
        <div className="el-setbar">
          {naming
            ? <input autoFocus defaultValue={user.name} aria-label={S.rename} onBlur={(e) => { save([renameCollection(user, e.target.value, Date.now())]); setNaming(false); }}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
            : <button type="button" className="pill" onClick={() => setNaming(true)}>{S.rename}</button>}
          <button type="button" className="pill" aria-label={S.setUp} onClick={() => shiftSet(-1)}>‹</button>
          <button type="button" className="pill" aria-label={S.setDown} onClick={() => shiftSet(1)}>›</button>
          <button type="button" className="pill danger" onClick={() => { save([deleteCollection(user, Date.now())]); setTab('notes'); }}>{S.deleteSet}</button>
        </div>
      )}
      <div className="el-grid">
        {tiles.map((t, k) => (
          <button key={t.ref} type="button" className="el-tile" aria-label={S.elementN(k + 1)}
            onPointerDown={(e) => down(t, e)} onPointerMove={move} onPointerUp={up}
            onPointerCancel={() => { const d = drag.current; drag.current = null; if (d) { window.clearTimeout(d.timer); d.ghost?.remove(); } }}
            onContextMenu={(e) => { e.preventDefault(); if (t.ref.startsWith('u:')) setMenu({ ref: t.ref, x: e.clientX, y: e.clientY }); }}>
            <Thumb t={t} />
          </button>
        ))}
        {!tiles.length && <p className="el-empty">{S.emptySet}</p>}
      </div>
      {menu && menuSet && menuId && (
        <div className="backdrop clear" onPointerDown={(e) => { if (e.target === e.currentTarget) setMenu(null); }}>
          <div className="popover" role="menu" style={{ left: Math.min(menu.x, window.innerWidth - 240), top: Math.min(menu.y, window.innerHeight - 200) }}>
            {live.filter((c) => c.id !== menuSet.id).map((c) => (
              <button key={c.id} type="button" role="menuitem" className="menu-item" onClick={() => {
                const r = moveElement(menuSet, c, menuId, Date.now()); if (r) save(r); setMenu(null);
              }}><span>{S.moveToSet} {c.name}</span></button>
            ))}
            <button type="button" role="menuitem" className="menu-item danger" onClick={() => { save([removeElement(menuSet, menuId, Date.now())]); setMenu(null); }}>
              <span>{S.deleteElement}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
