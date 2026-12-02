import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { fontCss, inkColor, LINE_HEIGHT, MIN_TEXT_W, TEXT_PAD, type Engine, type TextEditInfo } from '../../ink';
import { S } from '../strings';

/** Below this the textarea is drawn larger and scaled down, so Safari never zooms on focus. */
const MIN_INPUT_PX = 16;
const KEYBOARD_MARGIN = 16;

/**
 * A real <textarea> laid exactly over the text box being edited (same font, width, line height;
 * page zoom and rotation by CSS transform), so the system keyboard, IME and Scribble work natively.
 */
export function TextEditor({ engine }: { engine: Engine }) {
  const [info, setInfo] = useState<TextEditInfo | null>(null);
  useEffect(() => engine.subscribeText(setInfo), [engine]);
  if (!info) return null;
  return <Box key={info.item.id} engine={engine} info={info} />;
}

function Box({ engine, info }: { engine: Engine; info: TextEditInfo }) {
  const wrap = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const it = info.item;
  const f = Math.max(1, MIN_INPUT_PX / it.fontSize);
  const dark = engine.pages().find((p) => p.id === info.pageId)?.paper.color === 'dark';

  const place = () => {
    const el = wrap.current, ps = engine.pageScreen(info.pageId);
    if (!el || !ps) return;
    const k = ps.scale / f;
    el.style.transform = `translate(${ps.x + it.x * ps.scale}px, ${ps.y + it.y * ps.scale}px) rotate(${it.rotation}rad) scale(${k})`;
    el.style.setProperty('--k', String(k));
  };
  const grow = () => {
    const t = ta.current;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = `${t.scrollHeight}px`;
  };

  /** Keep the box above the on-screen keyboard: pan the page when its bottom is covered. */
  const reveal = () => {
    const vv = window.visualViewport, t = ta.current;
    if (!vv || !t || document.activeElement !== t) return;
    const bottom = t.getBoundingClientRect().bottom;
    const limit = vv.offsetTop + vv.height - KEYBOARD_MARGIN;
    if (bottom > limit) engine.panBy(0, -(bottom - limit));
  };

  useLayoutEffect(() => { place(); grow(); });
  useEffect(() => engine.subscribeView(place));
  useEffect(() => {
    const t = ta.current!;
    t.focus({ preventScroll: true });
    t.setSelectionRange(t.value.length, t.value.length);
    const vv = window.visualViewport;
    const later = () => window.setTimeout(reveal, 50);
    vv?.addEventListener('resize', later);
    vv?.addEventListener('scroll', later);
    return () => { vv?.removeEventListener('resize', later); vv?.removeEventListener('scroll', later); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Restyling from the dock row may take focus away on touch screens: give it back.
  useEffect(() => { if (document.activeElement !== ta.current) ta.current?.focus({ preventScroll: true }); },
    [it.font, it.fontSize, it.color, it.bold, it.italic, it.align, it.bg]);

  /** Side handles: drag changes the width (the left one also moves the box). */
  const dragSide = (side: -1 | 1) => (e: RPointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget, id = e.pointerId;
    el.setPointerCapture(id);
    const x0 = e.clientX, y0 = e.clientY, start = { x: it.x, y: it.y, w: it.w };
    const c = Math.cos(it.rotation), s = Math.sin(it.rotation);
    const move = (ev: PointerEvent) => {
      const scale = engine.pageScreen(info.pageId)?.scale ?? 1;
      const d = ((ev.clientX - x0) * c + (ev.clientY - y0) * s) / scale;
      const w = Math.max(MIN_TEXT_W, start.w + side * d);
      const shift = side < 0 ? start.w - w : 0;
      engine.updateText({ w, x: start.x + shift * c, y: start.y + shift * s });
    };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <div ref={wrap} className="text-edit" style={{ width: it.w * f }}>
      <textarea
        ref={ta}
        className="text-input"
        aria-label={S.textBox}
        value={it.text}
        rows={1}
        spellCheck={false}
        style={{
          font: fontCss(it, it.fontSize * f), lineHeight: LINE_HEIGHT, padding: TEXT_PAD * f,
          color: it.bg ? it.color : inkColor(it.color, dark), caretColor: it.bg ? it.color : inkColor(it.color, dark),
          background: it.bg ?? 'transparent', textAlign: it.align,
        }}
        onChange={(e) => { engine.updateText({ text: e.target.value }); reveal(); }}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); engine.commitText(); } }}
      />
      <span className="side-handle left" role="slider" aria-label={S.boxWidth} aria-valuenow={Math.round(it.w)} onPointerDown={dragSide(-1)} />
      <span className="side-handle right" role="slider" aria-label={S.boxWidth} aria-valuenow={Math.round(it.w)} onPointerDown={dragSide(1)} />
    </div>
  );
}
