import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Engine, SelectionAction, SelectionInfo } from '../../ink';
import { Popover } from '../common/Overlay';
import { CopyIcon, TrashIcon } from '../icons';
import { COLOR_NAMES, COLORS } from '../palette';
import { S } from '../strings';
import { CropIcon, CutIcon, DuplicateIcon, FillIcon, FrontIcon, ToBackIcon } from '../toolIcons';

/** Space the rotate knob takes above the frame. */
const ABOVE_FRAME = 56;
const MARGIN = 8;
/** Below both dock rows. */
const DOCK_BOTTOM = 124;

function B({ label, onClick, children }: { label: string; onClick(): void; children: ReactNode }) {
  return <button type="button" className="btn" aria-label={label} onClick={onClick}>{children}</button>;
}

/**
 * Floating action bar above the selection. React re-renders only when the bar appears/disappears
 * or its buttons change; position updates (pan, zoom) are written straight to the element.
 */
export function SelectionBar({ engine, hidden, onCrop }: { engine: Engine; hidden: boolean; onCrop(id: string): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const info = useRef<SelectionInfo | null>(null);
  const [shown, setShown] = useState<{ fillable: boolean; filled: boolean; image: string | null; onlyImages: boolean } | null>(null);
  const [colors, setColors] = useState<DOMRect | null>(null);

  const place = () => {
    const el = ref.current, i = info.current;
    if (!el || !i) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    const left = Math.min(vw - w - MARGIN, Math.max(MARGIN, (i.left + i.right) / 2 - w / 2));
    let top = i.top - ABOVE_FRAME - h;
    if (top < DOCK_BOTTOM) top = Math.min(vh - h - MARGIN, i.bottom + 16); // under the dock: go below instead
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(MARGIN, top))}px)`;
  };

  useEffect(() => engine.subscribeSelection((i) => {
    info.current = i;
    const next = i && !i.dragging ? { fillable: i.fillable, filled: i.filled, image: i.image, onlyImages: i.onlyImages } : null;
    setShown((prev) => (prev?.fillable === next?.fillable && prev?.filled === next?.filled && prev?.image === next?.image && prev?.onlyImages === next?.onlyImages ? prev : next));
    if (!next) setColors(null);
    place();
  }), [engine]);
  useLayoutEffect(place, [shown, hidden]);

  if (!shown || hidden) return null;
  const act = (a: SelectionAction) => () => engine.selectionAction(a);
  return (
    <>
      <div ref={ref} className="sel-bar" role="toolbar" aria-label={S.selection}>
        <B label={S.cut} onClick={act('cut')}><CutIcon /></B>
        <B label={S.copy} onClick={act('copy')}><CopyIcon /></B>
        <B label={S.duplicateItems} onClick={act('duplicate')}><DuplicateIcon /></B>
        <B label={S.deleteItems} onClick={act('delete')}><TrashIcon /></B>
        <span className="divider" />
        {!shown.onlyImages && <B label={S.color} onClick={() => setColors(ref.current!.getBoundingClientRect())}><span className="color-dot" /></B>}
        {shown.fillable && <B label={S.fill} onClick={act('fill')}><FillIcon on={shown.filled} /></B>}
        {shown.image && <B label={S.crop} onClick={() => onCrop(shown.image!)}><CropIcon /></B>}
        <B label={S.toFront} onClick={act('front')}><FrontIcon /></B>
        <B label={S.toBack} onClick={act('back')}><ToBackIcon /></B>
      </div>
      {colors && (
        <Popover anchor={colors} onClose={() => setColors(null)} label={S.color}>
          <div className="tool-options">
            {COLORS.pen.map((c, k) => (
              <button key={c} type="button" className="btn swatch" aria-label={COLOR_NAMES.pen[k]}
                onClick={() => { engine.recolorSelection(c); setColors(null); }}>
                <span style={{ background: c }} />
              </button>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}

/** Tiny "paste" bubble offered by a long-press or right-click on empty paper. */
export function PasteBubble({ engine }: { engine: Engine }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => engine.subscribeBubble(setAt), [engine]);
  useEffect(() => {
    if (!at) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') engine.dismissBubble(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [at, engine]);
  if (!at) return null;
  return (
    <button type="button" className="paste-bubble" style={{ left: at.x, top: at.y }} onClick={() => engine.paste()}>
      {S.paste}
    </button>
  );
}
