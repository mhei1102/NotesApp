/** Whiteboard controls: zoom chip (fit content, back to centre), mini-map, background choice. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BOARD_COLORS, BOARD_PATTERNS, PAPER_FILL, type BoardInfo, type Engine } from '../../ink';
import type { Paper } from '../../model/types';
import { CentreIcon, FitAllIcon, MapIcon } from '../b12bIcons';
import { S } from '../strings';
import { fromMap, mapFit, mapRegion, toMap, type Box, type MapFit } from './boardPlan';

/** Board view info, re-read on every view change. */
function useBoardInfo(engine: Engine): BoardInfo | null {
  const ref = useRef<{ v: BoardInfo | null; n: number }>({ v: null, n: -1 });
  const [n, bump] = useState(0);
  useEffect(() => engine.subscribeView(() => bump((x) => x + 1)), [engine]);
  if (ref.current.n !== n) ref.current = { v: engine.boardInfo(), n };
  return ref.current.v;
}

export function ZoomChip({ engine, mini, onMini }: { engine: Engine; mini: boolean; onMini(): void }) {
  const info = useBoardInfo(engine);
  return (
    <>
      <button type="button" className="btn float-btn" aria-label={S.fitContent} title={S.fitContent} onClick={() => engine.fitContent()}><FitAllIcon /></button>
      <button type="button" className="page-indicator zoom-chip" aria-label={S.backToCentre} title={S.backToCentre} onClick={() => engine.boardCentre()}>
        <CentreIcon /> {Math.round((info?.scale ?? 1) * 100)}%
      </button>
      <button type="button" className="btn float-btn" aria-label={S.miniMap} aria-pressed={mini} onClick={onMini}><MapIcon /></button>
    </>
  );
}

const MW = 168, MH = 120;

export function MiniMap({ engine }: { engine: Engine }) {
  const info = useBoardInfo(engine);
  const frozen = useRef<MapFit | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  if (!info) return null;
  const fit = frozen.current ?? mapFit(mapRegion(info.content, info.view), MW, MH);
  const rect = (b: Box, cls: string) => {
    const [x0, y0] = toMap(fit, b.x0, b.y0), [x1, y1] = toMap(fit, b.x1, b.y1);
    return <rect className={cls} x={x0} y={y0} width={Math.max(2, x1 - x0)} height={Math.max(2, y1 - y0)} rx="2" />;
  };
  const panAt = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    engine.panTo(...fromMap(frozen.current ?? fit, e.clientX - r.left, e.clientY - r.top));
  };
  return (
    <svg ref={svg} className="mini-map" width={MW} height={MH} role="img" aria-label={S.miniMap}
      onPointerDown={(e) => { frozen.current = fit; e.currentTarget.setPointerCapture(e.pointerId); panAt(e); }}
      onPointerMove={(e) => { if (frozen.current) panAt(e); }}
      onPointerUp={() => { frozen.current = null; }} onPointerCancel={() => { frozen.current = null; }}>
      {info.content && rect(info.content, 'mm-content')}
      {rect(info.view, 'mm-view')}
    </svg>
  );
}

/** Background colour and pattern of the board. */
export function BoardPrefs({ engine }: { engine: Engine }) {
  const page = () => engine.pages()[0];
  const subscribe = (fn: () => void) => engine.subscribe(fn);
  const paper = useSyncExternalStore(subscribe, () => page()?.paper);
  if (!paper) return null;
  const set = (patch: Partial<Paper>) => engine.setPaper(0, { ...paper, ...patch });
  return (
    <>
      <div className="pref-row"><span>{S.boardColor}</span>
        <div className="swatch-row" role="radiogroup" aria-label={S.boardColor}>
          {BOARD_COLORS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={paper.color === c} aria-label={S.paperColors[c]} className="board-swatch"
              style={{ background: PAPER_FILL[c] }} onClick={() => set({ color: c })} />
          ))}
        </div>
      </div>
      <div className="pref-row"><span>{S.boardPattern}</span>
        <div className="segmented" role="radiogroup" aria-label={S.boardPattern}>
          {BOARD_PATTERNS.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={paper.template === t} onClick={() => set({ template: t })}>{S.boardPatterns[t]}</button>
          ))}
        </div>
      </div>
    </>
  );
}
