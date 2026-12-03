/** Icons added in batch 10a: pencil, settings, lock, screenshot, arrange, flip, keep ratio, lasso modes. */
import type { AlignMode } from '../ink';
import { Icon } from './icons';

export const PencilIcon = () => (
  <Icon>
    <path d="M15.5 4.5l4 4L9 19l-5 1 1-5z" />
    <path d="M13.5 6.5l4 4M5 15l4 4" />
  </Icon>
);

/** Graphite dots, denser for softer leads. */
export function PencilStyleIcon({ style }: { style: 'hard' | 'standard' | 'soft' }) {
  const n = style === 'hard' ? 5 : style === 'standard' ? 9 : 14;
  return (
    <Icon>
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={5 + ((i * 7) % 14)} cy={9 + ((i * 5) % 6)} r={0.9} fill="currentColor" stroke="none" />
      ))}
    </Icon>
  );
}

export const SlidersIcon = () => (
  <Icon><path d="M5 7h9M18 7h1M5 17h3M12 17h7" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></Icon>
);

export const LockIcon = ({ open = false }: { open?: boolean }) => (
  <Icon>
    <rect x="5.5" y="11" width="13" height="9" rx="2" />
    <path d={open ? 'M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2' : 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'} />
  </Icon>
);

export const ScreenshotIcon = () => (
  <Icon>
    <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);

export const ArrangeIcon = () => (
  <Icon><path d="M4 4v16" /><rect x="7" y="6" width="10" height="4" rx="1" /><rect x="7" y="14" width="6" height="4" rx="1" /></Icon>
);

export const FlipIcon = ({ axis }: { axis: 'h' | 'v' }) => (
  <Icon>
    <g transform={axis === 'v' ? 'rotate(90 12 12)' : undefined}>
      <path d="M12 3v18" strokeDasharray="2 2" />
      <path d="M9 7L4 17h5zM15 7l5 10h-5z" />
    </g>
  </Icon>
);

export const RatioIcon = ({ on }: { on: boolean }) => (
  <Icon>
    <rect x="4" y="7" width="16" height="10" rx="1.5" strokeDasharray={on ? undefined : '2.5 2'} />
    <path d="M9 12h6M13 10l2 2-2 2" />
  </Icon>
);

export const SelectAllIcon = () => (
  <Icon><rect x="4" y="4" width="16" height="16" rx="2" strokeDasharray="2.6 2.4" /><path d="M8.5 12l2.5 2.5 4.5-5" /></Icon>
);

export const RectLassoIcon = () => (
  <Icon><rect x="4.5" y="5.5" width="15" height="13" rx="1" strokeDasharray="2.6 2.4" /></Icon>
);

/** Six align modes as bars against a guide line. */
export function AlignModeIcon({ mode }: { mode: AlignMode }) {
  const v = mode === 'top' || mode === 'middle' || mode === 'bottom';
  const at = mode === 'left' || mode === 'top' ? 4 : mode === 'right' || mode === 'bottom' ? 20 : 12;
  const bars = [[12, 4], [8, 8]] as const;
  return (
    <Icon>
      <g transform={v ? 'rotate(90 12 12) scale(1 -1) translate(0 -24)' : undefined}>
        <path d={`M${at} 3v18`} />
        {bars.map(([len, y], i) => {
          const x = at === 4 ? 6 : at === 20 ? 18 - len : 12 - len / 2;
          return <rect key={i} x={x} y={y + i * 5} width={len} height={4} rx={1} />;
        })}
      </g>
    </Icon>
  );
}

export const DistributeIcon = ({ axis }: { axis: 'h' | 'v' }) => (
  <Icon>
    <g transform={axis === 'v' ? 'rotate(90 12 12)' : undefined}>
      <path d="M3 4v16M21 4v16" /><rect x="9.5" y="7" width="5" height="10" rx="1" />
    </g>
  </Icon>
);
