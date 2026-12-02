import { useId } from 'react';
import { COVER_COLORS, COVER_DESIGNS, coverDesignOf } from '../../model/paper';
import { S } from '../strings';
import { ColorDots, Row } from './Swatches';

const W = 100, H = 134;
const LIGHT = 'rgba(255,255,255,0.22)', SHADE = 'rgba(0,0,0,0.16)';

/** Original cover artwork drawn in code: a design id on a colour (unknown ids draw plain). */
export function CoverArt({ color, design, className }: { color: string; design?: string; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const d = coverDesignOf(design);
  const art = (() => {
    switch (d) {
      case 'band': return <><rect y={82} width={W} height={20} fill={LIGHT} /><rect y={104} width={W} height={3} fill={LIGHT} /></>;
      case 'spine': return <><rect width={16} height={H} fill={SHADE} /><path d={`M19 0V${H}`} stroke={LIGHT} strokeWidth={1.5} /></>;
      case 'corners': {
        const dots = [];
        for (let r = 0; r < 5; r++) for (let c = 0; c < 5 - r; c++) dots.push(<circle key={`${r}-${c}`} cx={W - 10 - c * 9} cy={10 + r * 9} r={2.4} fill={LIGHT} />);
        return <>{dots}</>;
      }
      case 'diagonal': return <>
        <pattern id={`dg${uid}`} width={12} height={12} patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width={5} height={12} fill={LIGHT} />
        </pattern>
        <rect width={W} height={H} fill={`url(#dg${uid})`} />
      </>;
      case 'emboss': return <>
        <pattern id={`em${uid}`} width={10} height={10} patternUnits="userSpaceOnUse">
          <path d="M0 .5H10M.5 0V10" stroke={SHADE} strokeWidth={1} /><path d="M0 1.5H10M1.5 0V10" stroke={LIGHT} strokeWidth={0.6} />
        </pattern>
        <rect width={W} height={H} fill={`url(#em${uid})`} />
      </>;
      case 'halftone': {
        const dots = [];
        for (let y = 6; y < H; y += 9) for (let x = 6 + ((y / 9) % 2) * 4.5; x < W; x += 9) {
          const r = Math.max(0, ((y - 30) / H) * 3.6);
          if (r > 0.3) dots.push(<circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={LIGHT} />);
        }
        return <>{dots}</>;
      }
      case 'label': return <>
        <rect x={22} y={30} width={56} height={30} rx={4} fill="rgba(255,255,255,0.85)" />
        <path d="M30 41h40M30 49h26" stroke={color} strokeWidth={2} strokeLinecap="round" opacity={0.5} />
      </>;
      case 'stitch': return <rect x={7} y={7} width={W - 14} height={H - 14} rx={5} fill="none" stroke={LIGHT} strokeWidth={1.6} strokeDasharray="4 3" />;
      case 'waves': return <>{[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M0 ${92 + i * 9}q12.5 -7 25 0t25 0t25 0t25 0`} fill="none" stroke={LIGHT} strokeWidth={2.2} />
      ))}</>;
      default: return null;
    }
  })();
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect width={W} height={H} fill={color} />
      {art}
    </svg>
  );
}

export interface CoverValue { color: string; design?: string }

export function CoverPicker({ value, onChange }: { value: CoverValue; onChange(v: CoverValue): void }) {
  return (
    <div className="cover-picker">
      <Row label={S.coverDesign}>
        {COVER_DESIGNS.map((d) => (
          <button key={d} type="button" role="radio" aria-checked={value.design !== undefined && coverDesignOf(value.design) === d} aria-label={S.coverDesigns[d]}
            title={S.coverDesigns[d]} className="tile cover-tile" onClick={() => onChange({ ...value, design: d })}>
            <CoverArt color={value.color} design={d} />
          </button>
        ))}
      </Row>
      <ColorDots colors={COVER_COLORS} value={value.color} label={S.coverColor} onChange={(color) => onChange({ ...value, color })} />
    </div>
  );
}
