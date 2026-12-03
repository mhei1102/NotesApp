import type { ReactNode } from 'react';
import type { ShapeKind } from '../model/types';
import { Icon } from './icons';

export const LassoIcon = () => (
  <Icon>
    <path d="M12 4c4.4 0 8 2.5 8 5.5S16.4 15 12 15c-1.3 0-2.6-.2-3.7-.6" strokeDasharray="2.6 2.6" />
    <path d="M8.3 14.4C5.8 13.5 4 11.6 4 9.5 4 6.5 7.6 4 12 4" strokeDasharray="2.6 2.6" />
    <path d="M8.3 14.4c-.9 1.2-1.1 2.8-.3 4.1.9 1.4 2.6 1.7 3.6 1" />
  </Icon>
);

export const ShapesIcon = () => (
  <Icon>
    <circle cx="8.5" cy="8.5" r="4.5" />
    <path d="M12 13h8v7h-8z" />
  </Icon>
);

const SHAPE_PATHS: Record<ShapeKind, ReactNode> = {
  line: <path d="M5 19L19 5" />,
  arrow: <><path d="M5 19L19 5" /><path d="M11 5h8v8" /></>,
  rect: <rect x="4" y="6" width="16" height="12" rx="1" />,
  ellipse: <ellipse cx="12" cy="12" rx="8.5" ry="6" />,
  triangle: <path d="M12 4.5l8.5 15h-17z" />,
  roundRect: <rect x="4" y="6" width="16" height="12" rx="4" />,
  diamond: <path d="M12 3.5l8.5 8.5-8.5 8.5L3.5 12z" />,
  pentagon: <path d="M12 3.8l8 5.8-3 9.6H7l-3-9.6z" />,
  hexagon: <path d="M3.5 12l4.2-7.5h8.6l4.2 7.5-4.2 7.5H7.7z" />,
  star: <path d="M12 3.5l2.5 5.6 6 .6-4.6 4 1.4 6-5.3-3.2-5.3 3.2 1.4-6-4.6-4 6-.6z" />,
  rightTriangle: <path d="M5 4.5v15h14z" />,
  elbow: <><path d="M4.5 18.5h7.5v-13h7.5" /><circle cx="4.5" cy="18.5" r="1.3" /><circle cx="19.5" cy="5.5" r="1.3" /></>,
  curve: <><path d="M4.5 18.5C12 18.5 12 5.5 19.5 5.5" /><circle cx="4.5" cy="18.5" r="1.3" /><circle cx="19.5" cy="5.5" r="1.3" /></>,
};
export const ShapeIcon = ({ kind }: { kind: ShapeKind }) => <Icon>{SHAPE_PATHS[kind]}</Icon>;

export const CutIcon = () => (
  <Icon>
    <circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="18" r="2.5" />
    <path d="M7.8 16.2L17 4M16.2 16.2L7 4" />
  </Icon>
);

export const DuplicateIcon = () => (
  <Icon>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
    <path d="M14 11v6M11 14h6" />
  </Icon>
);

export const FillIcon = ({ on }: { on: boolean }) => (
  <Icon>
    <rect x="4.5" y="4.5" width="15" height="15" rx="3" fill={on ? 'currentColor' : 'none'} fillOpacity={on ? 0.3 : 0} />
  </Icon>
);

export const FrontIcon = () => (
  <Icon>
    <rect x="3.5" y="9.5" width="10" height="10" rx="1.5" strokeDasharray="2 2" />
    <rect x="9.5" y="4.5" width="10" height="10" rx="1.5" fill="currentColor" fillOpacity="0.25" />
  </Icon>
);

export const ToBackIcon = () => (
  <Icon>
    <rect x="9.5" y="4.5" width="10" height="10" rx="1.5" fill="currentColor" fillOpacity="0.25" />
    <rect x="3.5" y="9.5" width="10" height="10" rx="1.5" fill="var(--icon-fill, #fff)" />
  </Icon>
);

export const TextIcon = () => (
  <Icon>
    <path d="M5 6V4.5h14V6" />
    <path d="M12 4.5v15" />
    <path d="M9 19.5h6" />
  </Icon>
);

export const ImageIcon = () => (
  <Icon>
    <rect x="3.5" y="5" width="17" height="14" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="M4 17l5-4.5 3.5 3 3-2.5L20 17" />
  </Icon>
);

export const CropIcon = () => (
  <Icon>
    <path d="M7 3v14h14" />
    <path d="M3 7h14v14" />
  </Icon>
);

export const AlignIcon = ({ align }: { align: 'left' | 'center' | 'right' }) => {
  const [x0, x1] = align === 'left' ? [5, 14] : align === 'center' ? [7.5, 16.5] : [10, 19];
  return <Icon><path d={`M5 6h14M${x0} 10H${x1}M5 14h14M${x0} 18H${x1}`} /></Icon>;
};

export const BgIcon = ({ color }: { color: string | null }) => (
  <Icon>
    <rect x="4.5" y="4.5" width="15" height="15" rx="3" fill={color ?? 'none'} strokeDasharray={color ? undefined : '2.5 2.5'} />
    <path d="M9.5 15.5l2.5-7 2.5 7M10.4 13h3.2" />
  </Icon>
);

export const TapeIcon = () => (
  <Icon>
    <path d="M3.5 14.5l11-11 6 6-11 11z" />
    <path d="M7 11l6 6M10 8l6 6" strokeDasharray="2 2.4" />
  </Icon>
);

export const LaserIcon = () => (
  <Icon>
    <path d="M4 20l9-9" />
    <path d="M14 10l1.5-1.5" />
    <circle cx="17.5" cy="6.5" r="2.2" fill="currentColor" stroke="none" />
    <path d="M17.5 2v1.5M22 6.5h-1.5M20.7 3.3l-1 1" />
  </Icon>
);

/** Pen style: the same curve drawn with the style's typical width profile. */
export function PenStyleIcon({ style }: { style: 'fountain' | 'ball' | 'brush' }) {
  const d = 'M4 17c3-7 5-9 7-6s3 4 5 0 2-6 4-6';
  if (style === 'ball') return <Icon><path d={d} strokeWidth="1.6" /></Icon>;
  if (style === 'fountain') return <Icon><path d={d} strokeWidth="1.4" /><path d="M9 12.3c1-1.5 1.5-1.9 2-1.3s1.4 2 2 2.2" strokeWidth="2.6" /></Icon>;
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 17.5c3-7.5 5.5-9.6 7.6-6.4s2.7 3.8 4.6.2 2.4-6.1 4.8-6.3c-2 .8-2.6 3-3.9 6.4-1.5 3.6-3.3 3.9-5.3.9s-3.7-1.7-7.8 5.2z" fill="currentColor" />
    </svg>
  );
}

export function TapePatternIcon({ pattern }: { pattern: 'solid' | 'stripes' | 'grid' }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <defs><clipPath id={`tp-${pattern}`}><rect x="3" y="7" width="18" height="10" rx="2" /></clipPath></defs>
      <rect x="3" y="7" width="18" height="10" rx="2" fill="currentColor" opacity="0.85" />
      <g clipPath={`url(#tp-${pattern})`} stroke="#fff" strokeWidth={pattern === 'stripes' ? 1.6 : 1} opacity="0.8">
        {pattern === 'stripes' && [0, 4, 8, 12, 16, 20].map((x) => <path key={x} d={`M${x} 18l10-12`} />)}
        {pattern === 'grid' && <path d="M7 6v12M11 6v12M15 6v12M19 6v12M2 10h20M2 14h20" />}
      </g>
    </svg>
  );
}

export const RevealIcon = () => (
  <Icon>
    <path d="M3.5 14.5l11-11 6 6-11 11z" strokeDasharray="2.4 2.4" />
    <circle cx="12" cy="12" r="2" />
  </Icon>
);
