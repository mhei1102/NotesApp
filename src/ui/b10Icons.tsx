/** Icons for the ruler, zoom window, full screen, shortcuts and the gesture glyph. */
import { Icon } from './icons';

export const RulerIcon = () => (
  <Icon>
    <path d="M3.5 15.5L15.5 3.5l5 5-12 12z" />
    <path d="M7 12l1.8 1.8M9.5 9.5l2.6 2.6M12 7l1.8 1.8M14.5 4.5l1.6 1.6" />
  </Icon>
);
export const ZoomWinIcon = () => (
  <Icon>
    <rect x="3.5" y="4" width="17" height="16" rx="2" />
    <path d="M3.5 13.5h17" />
    <rect x="7" y="6.5" width="5" height="4" rx="0.8" strokeDasharray="1.6 1.4" />
    <path d="M7 17h7" />
  </Icon>
);
export const FullIcon = ({ exit = false }: { exit?: boolean }) => (
  <Icon>
    {exit
      ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
      : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
  </Icon>
);
export const KeyboardIcon = () => (
  <Icon>
    <rect x="3" y="6.5" width="18" height="11" rx="2" />
    <path d="M7 10h.01M10 10h.01M13 10h.01M16 10h.01M8 14h8" />
  </Icon>
);
export const ChevronSideIcon = ({ right = false }: { right?: boolean }) => (
  <Icon><path d={right ? 'M10 6l6 6-6 6' : 'M14 6l-6 6 6 6'} /></Icon>
);
export const NewLineIcon = () => (
  <Icon><path d="M19 6v5a3 3 0 0 1-3 3H6" /><path d="M9.5 10.5L6 14l3.5 3.5" /></Icon>
);
export const MarginIcon = () => (
  <Icon><path d="M8 3.5v17" strokeDasharray="2 2" /><path d="M11.5 8h8M11.5 12h8M11.5 16h5" /></Icon>
);
export const MinusIcon = () => <Icon><path d="M6 12h12" /></Icon>;
export const PlusSmallIcon = () => <Icon><path d="M12 6v12M6 12h12" /></Icon>;
export const HandleIcon = () => <Icon><path d="M8 12h8" strokeWidth="3" /></Icon>;
/** A short line with an arrowhead at its start (`end` = at its right end). */
export const HeadEndIcon = ({ end }: { end: boolean }) => (
  <svg width="26" height="14" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7h20" />
    <path d={end ? 'M18 3l5 4-5 4' : 'M8 3L3 7l5 4'} />
  </svg>
);
