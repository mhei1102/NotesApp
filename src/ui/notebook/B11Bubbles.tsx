/** Floating bubbles: a tapped link (open / edit / remove), selected PDF text or a text mark, and the "back" chip. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { LinkEvent, TextSelInfo } from '../../ink';
import type { TextMarkKind } from '../../ink/types';
import { BackIcon } from '../b11Icons';
import { S } from '../strings';

/** Bubble placed above (or below) a surface-px anchor, kept on screen. */
function Float({ x, y, below, children, label, onClose }: { x: number; y: number; below: number; children: ReactNode; label: string; onClose?(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    let top = y - h - 12;
    if (top < 8) top = below + 12;
    setPos({ left: Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2)), top: Math.min(top, window.innerHeight - h - 8) });
  }, [x, y, below]);
  useEffect(() => {
    if (!onClose) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div ref={ref} className="sel-bubble b11-bubble" role="toolbar" aria-label={label} onPointerDown={(e) => e.stopPropagation()}
      style={pos ?? { visibility: 'hidden', left: 0, top: 0 }}>
      {children}
    </div>
  );
}

const Btn = ({ on, children, label, pressed }: { on(): void; children: ReactNode; label?: string; pressed?: boolean }) => (
  <button type="button" aria-label={label} aria-pressed={pressed} onClick={on}>{children}</button>
);

export function LinkBubble({ ev, onOpen, onEdit, onRemove, onClose }: { ev: LinkEvent; onOpen(): void; onEdit(): void; onRemove(): void; onClose(): void }) {
  const editable = !ev.hit.pdf && !ev.hit.text; // text links are edited from the text style row
  return (
    <Float x={ev.x} y={ev.y - 8} below={ev.y + 8} label={S.link} onClose={onClose}>
      <Btn on={onOpen}>{S.openLink}</Btn>
      {editable && <Btn on={onEdit}>{S.editLink}</Btn>}
      {editable && <Btn on={onRemove}>{S.removeLink}</Btn>}
    </Float>
  );
}

const MARK_KINDS: TextMarkKind[] = ['highlight', 'underline', 'strike'];

export function TextSelBubble({ info, colors, onCopy, onMark, onSearch, onLink, onEdit }: {
  info: TextSelInfo; colors: string[];
  onCopy(): void; onMark(k: TextMarkKind): void; onSearch(): void; onLink(): void;
  onEdit(patch: { kind?: TextMarkKind; color?: string } | null): void;
}) {
  const m = info.mark;
  return (
    <Float x={info.x} y={info.y} below={info.bottom} label={S.selectText}>
      <Btn on={onCopy}>{S.copy}</Btn>
      {info.source === 'pdf' && <>
        {MARK_KINDS.map((k) => <Btn key={k} on={() => onMark(k)}>{S.markKinds[k]}</Btn>)}
        <Btn on={onSearch}>{S.searchHere}</Btn>
        <Btn on={onLink}>{S.addLink}</Btn>
      </>}
      {m && <>
        {MARK_KINDS.map((k) => <Btn key={k} pressed={m.kind === k} on={() => onEdit({ kind: k })}>{S.markKinds[k]}</Btn>)}
        {colors.slice(0, 5).map((c) => (
          <button key={c} type="button" className="b11-swatch" aria-label={c} aria-pressed={m.color === c} onClick={() => onEdit({ color: c })}>
            <span style={{ background: c }} />
          </button>
        ))}
        <Btn on={() => onEdit(null)}>{S.delete}</Btn>
      </>}
    </Float>
  );
}

/** "Back to page n" after following a page link; goes away after 10 s. */
export function BackChip({ label, onBack, onGone }: { label: string; onBack(): void; onGone(): void }) {
  useEffect(() => { const t = window.setTimeout(onGone, 10000); return () => window.clearTimeout(t); }, [onGone]);
  return (
    <button type="button" className="back-chip" onClick={() => { onBack(); onGone(); }}>
      <BackIcon /><span>{label}</span>
    </button>
  );
}
