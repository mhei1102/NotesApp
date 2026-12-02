import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { hexToHsv, hsvToHex, normalizeHex, READY_COLORS, type Hsv } from '../color';
import { S } from '../strings';

/** Pointer drag on an element, reporting 0..1 fractions of its box. */
function useDrag(onMove: (fx: number, fy: number) => void) {
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onMove(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  };
  return {
    onPointerDown(e: RPointerEvent<HTMLDivElement>) { e.currentTarget.setPointerCapture(e.pointerId); move(e); },
    onPointerMove(e: RPointerEvent<HTMLDivElement>) { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); },
  };
}

/**
 * Saturation/brightness square, hue strip, hex field and ready-made colours. Every change is
 * reported at once (the slot updates live). Optional opacity slider (highlighter).
 */
export function ColorEditor({ color, onChange, alpha, onAlpha }: {
  color: string; onChange(hex: string): void; alpha?: number; onAlpha?(a: number): void;
}) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(color));
  const [hex, setHex] = useState(color);
  const own = useRef(color);
  // A colour coming from outside (another slot, ready-made colour) resets the editor.
  useEffect(() => {
    if (color === own.current) return;
    own.current = color;
    setHsv(hexToHsv(color));
    setHex(color);
  }, [color]);
  const put = (next: Hsv) => {
    setHsv(next);
    const h = hsvToHex(next);
    own.current = h;
    setHex(h);
    onChange(h);
  };
  const pick = (h: string) => { own.current = h; setHsv(hexToHsv(h)); setHex(h); onChange(h); };
  const sv = useDrag((fx, fy) => put({ ...hsv, s: fx, v: 1 - fy }));
  const hue = useDrag((fx) => put({ ...hsv, h: fx * 360 }));
  const commitHex = () => { const h = normalizeHex(hex); if (h) pick(h); else setHex(hsvToHex(hsv)); };

  return (
    <div className="color-editor">
      <div className="sv-square" role="slider" aria-label={S.saturation} aria-valuenow={Math.round(hsv.s * 100)}
        style={{ background: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }} {...sv}>
        <span className="knob" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hsvToHex(hsv) }} />
      </div>
      <div className="hue-strip" role="slider" aria-label={S.hue} aria-valuenow={Math.round(hsv.h)} {...hue}>
        <span className="knob" style={{ left: `${(hsv.h / 360) * 100}%`, background: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }} />
      </div>
      <div className="color-fields">
        <span className="color-now" style={{ background: hsvToHex(hsv), opacity: alpha ?? 1 }} />
        <input className="hex-field" aria-label={S.hex} value={hex} maxLength={7} spellCheck={false} autoCapitalize="off"
          onChange={(e) => setHex(e.target.value)} onBlur={commitHex}
          onKeyDown={(e) => { if (e.key === 'Enter') commitHex(); }} />
      </div>
      {alpha !== undefined && onAlpha && (
        <label className="range-row">
          <span>{S.opacity}</span>
          <input type="range" min={20} max={60} step={1} value={Math.round(alpha * 100)}
            onChange={(e) => onAlpha(Number(e.target.value) / 100)} />
          <span className="range-value">{Math.round(alpha * 100)}%</span>
        </label>
      )}
      <div className="ready-colors" role="group" aria-label={S.readyColors}>
        {READY_COLORS.map((c) => (
          <button key={c} type="button" className="btn swatch mini" aria-label={c} aria-pressed={c === hex} onClick={() => pick(c)}>
            <span style={{ background: c }} />
          </button>
        ))}
      </div>
    </div>
  );
}
