import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { inkColor, MIN_TEXT_W, TEXT_PAD, type Engine, type TextEditInfo } from '../../ink';
import { docText, plainDoc } from '../../ink/richmodel';
import { navCell } from '../../ink/tables';
import type { BoxStyle } from '../../model/rich';
import { S } from '../strings';
import { RichController } from './richInput';
import './rich.css';

/** Below this the editor is drawn larger and scaled down, so Safari never zooms on focus. */
const MIN_INPUT_PX = 16;
const KEYBOARD_MARGIN = 16;

/**
 * A contenteditable laid exactly over the text being edited (a text box, a note's text or a table
 * cell): same fonts, widths, paddings and line heights as the canvas layout; page zoom and rotation
 * by CSS transform. The system keyboard, IME and Scribble work natively.
 */
export function TextEditor({ engine }: { engine: Engine }) {
  const [info, setInfo] = useState<TextEditInfo | null>(null);
  useEffect(() => engine.subscribeText(setInfo), [engine]);
  if (!info) return null;
  return <Box key={info.item.id} engine={engine} info={info} />;
}

const rgba = (hex: string, a: number) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m || a >= 1) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

export function frameCss(fill: string | null, box: BoxStyle | undefined, f: number): CSSProperties {
  return {
    background: fill ? rgba(fill, box?.fillAlpha ?? 1) : 'transparent',
    border: box?.border ? `${(box.borderWidth ?? 1) * f}px ${box.border} ${box.borderColor ?? '#1d1d1f'}` : undefined,
    borderRadius: (box?.radius ?? 0) * f,
    boxShadow: box?.shadow ? `0 ${2 * f}px ${8 * f}px rgba(0,0,0,0.22)` : undefined,
  };
}

function Box({ engine, info }: { engine: Engine; info: TextEditInfo }) {
  const wrap = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const it = info.item;
  const itRef = useRef(it);
  itRef.current = it;
  const f = Math.max(1, MIN_INPUT_PX / it.fontSize);
  const onNote = info.host?.kind === 'note';
  const dark = !onNote && engine.pages().find((p) => p.id === info.pageId)?.paper.color === 'dark';
  const color = (c: string) => (it.bg || onNote ? c : inkColor(c, dark));

  const place = () => {
    const el = wrap.current, ps = engine.pageScreen(info.pageId);
    if (!el || !ps) return;
    const k = ps.scale / f;
    el.style.transform = `translate(${ps.x + it.x * ps.scale}px, ${ps.y + it.y * ps.scale}px) rotate(${it.rotation}rad) scale(${k})`;
    el.style.setProperty('--k', String(k));
  };

  /** Keep the box above the on-screen keyboard: pan the page when its bottom is covered. */
  const reveal = () => {
    const vv = window.visualViewport, t = root.current;
    if (!vv || !t || document.activeElement !== t) return;
    const bottom = t.getBoundingClientRect().bottom;
    const limit = vv.offsetTop + vv.height - KEYBOARD_MARGIN;
    if (bottom > limit) engine.panBy(0, -(bottom - limit));
  };

  useLayoutEffect(() => { place(); });
  useEffect(() => engine.subscribeView(place));
  useEffect(() => {
    const el = root.current!;
    const host = info.host;
    const ctl = new RichController(el, it.rich ?? plainDoc(it.text), {
      base: () => itRef.current,
      html: { f, color },
      change: (doc) => { engine.updateText({ rich: doc, text: docText(doc) }); window.setTimeout(reveal, 0); },
      commit: () => engine.commitText(),
      cell: host?.kind === 'cell',
      nav(dir) {
        if (host?.kind !== 'cell') return false;
        const t = engine.findItem(host.id)?.item;
        const to = t?.type === 'table' ? navCell(t, host.r, host.c, dir) : null;
        if (!to) return false;
        engine.editCell(host.id, to[0], to[1]);
        return true;
      },
    });
    el.focus({ preventScroll: true });
    ctl.render();
    const off = ctl.attach();
    const vv = window.visualViewport;
    const later = () => window.setTimeout(reveal, 50);
    vv?.addEventListener('resize', later);
    vv?.addEventListener('scroll', later);
    return () => { off(); vv?.removeEventListener('resize', later); vv?.removeEventListener('scroll', later); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const pad = (it.box?.pad ?? TEXT_PAD) * f;
  return (
    <div ref={wrap} className="text-edit" style={{ width: it.w * f }}>
      {!info.host && <div className="rich-frame" style={frameCss(it.bg, it.box, f)} />}
      <div ref={root} className="text-input rich-input" contentEditable suppressContentEditableWarning role="textbox" aria-multiline
        aria-label={info.host?.kind === 'cell' ? S.rich.cell(info.host.r + 1, info.host.c + 1) : info.host ? S.rich.sticky : S.textBox}
        spellCheck={false} style={{ padding: pad, caretColor: color(it.color), minHeight: 1 }} />
      {!info.host && <>
        <span className="side-handle left" role="slider" aria-label={S.boxWidth} aria-valuenow={Math.round(it.w)} onPointerDown={dragSide(-1)} />
        <span className="side-handle right" role="slider" aria-label={S.boxWidth} aria-valuenow={Math.round(it.w)} onPointerDown={dragSide(1)} />
      </>}
    </div>
  );
}
