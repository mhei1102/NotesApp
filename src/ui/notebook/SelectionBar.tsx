import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Engine, SelectionAction, SelectionInfo } from '../../ink';
import { Popover } from '../common/Overlay';
import { CopyIcon, ShareIcon, TrashIcon } from '../icons';
import { shareFile } from '../share';
import { COLOR_NAMES, COLORS } from '../palette';
import { S } from '../strings';
import { CropIcon, CutIcon, DuplicateIcon, FillIcon, FrontIcon, ToBackIcon } from '../toolIcons';
import { ArrangeIcon, LockIcon, RatioIcon, ScreenshotIcon } from '../editIcons';
import { ArrangePopover, shareScreenshot } from './SelectionExtras';
import { ElementsIcon, LinkIcon } from '../b11Icons';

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
interface Shown {
  fillable: boolean; filled: boolean; image: string | null; onlyImages: boolean; locked: boolean; keepRatio: boolean; count: number;
}

export function SelectionBar({ engine, hidden, onCrop, onNotice, onLink, onAddElement }: {
  engine: Engine; hidden: boolean; onCrop(id: string): void; onNotice(s: string): void; onLink?(): void; onAddElement?(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const info = useRef<SelectionInfo | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [colors, setColors] = useState<DOMRect | null>(null);
  const [arrange, setArrange] = useState<DOMRect | null>(null);
  const [tapFile, setTapFile] = useState<File | null>(null);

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
    const next: Shown | null = i && !i.dragging
      ? { fillable: i.fillable, filled: i.filled, image: i.image, onlyImages: i.onlyImages, locked: i.locked, keepRatio: i.keepRatio, count: i.count }
      : null;
    setShown((prev) => (prev && next && (Object.keys(next) as (keyof Shown)[]).every((k) => prev[k] === next[k]) ? prev : next));
    if (!next) { setColors(null); setArrange(null); }
    place();
  }), [engine]);
  useLayoutEffect(place, [shown, hidden]);

  const tap = tapFile && (
    <button type="button" className="btn float-btn share-tap" aria-label={S.tapToShare}
      onClick={() => { void shareFile(tapFile); setTapFile(null); }}><ShareIcon /></button>
  );
  if (!shown || hidden) return tap;
  const act = (a: SelectionAction) => () => engine.selectionAction(a);
  if (shown.locked) {
    return (
      <div ref={ref} className="sel-bar" role="toolbar" aria-label={S.selection}>
        <B label={S.unlockItems} onClick={act('unlock')}><LockIcon open /></B>
      </div>
    );
  }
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
        <span className="divider" />
        <B label={S.arrange} onClick={() => setArrange(ref.current!.getBoundingClientRect())}><ArrangeIcon /></B>
        <button type="button" className="btn" aria-label={S.keepRatio} aria-pressed={shown.keepRatio}
          onClick={() => engine.setKeepRatio(!shown.keepRatio)}><RatioIcon on={shown.keepRatio} /></button>
        <B label={S.screenshot} onClick={() => void shareScreenshot(engine, onNotice, setTapFile)}><ScreenshotIcon /></B>
        <B label={S.lockItems} onClick={act('lock')}><LockIcon /></B>
        <span className="divider" />
        {onLink && <B label={S.link} onClick={onLink}><LinkIcon /></B>}
        {onAddElement && <B label={S.addAsElement} onClick={onAddElement}><ElementsIcon /></B>}
      </div>
      {tap}
      {arrange && <ArrangePopover anchor={arrange} count={shown.count} onClose={() => setArrange(null)} onAction={(a) => engine.selectionAction(a)} />}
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
