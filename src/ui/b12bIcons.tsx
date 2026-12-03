/** Icons for scroll modes, presentation, split view and whiteboards (batch 12b). */
import { Icon } from './icons';

export const BoardIcon = () => (
  <Icon>
    <rect x="3.5" y="4.5" width="17" height="12" rx="1.5" />
    <path d="M8 20l2-3.5M16 20l-2-3.5M7 12.5c2-3 3.5-3 5 0s3 3 5-1" />
  </Icon>
);
export const SplitIcon = () => (
  <Icon><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M12 5v14" /></Icon>
);
export const SwapIcon = () => (
  <Icon><path d="M5 9h13l-3.5-3.5M19 15H6l3.5 3.5" /></Icon>
);
export const PresentIcon = () => (
  <Icon><rect x="3.5" y="4.5" width="17" height="11" rx="1.5" /><path d="M10.5 8.2v4l3.5-2z" fill="currentColor" /><path d="M12 15.5V20M8.5 20h7" /></Icon>
);
export const DotIcon = () => (
  <Icon><circle cx="12" cy="12" r="3.2" fill="currentColor" /><circle cx="12" cy="12" r="7" strokeDasharray="2 2.6" /></Icon>
);
export const TrailIcon = () => (
  <Icon><path d="M4 17c3-1 4-7 8-7s4 4 6 3" strokeDasharray="1 2.4" /><circle cx="19" cy="12.5" r="2.4" fill="currentColor" /></Icon>
);
export const KeepIcon = () => (
  <Icon><path d="M7 4.5h10v15l-5-3.6-5 3.6z" /></Icon>
);
export const FitAllIcon = () => (
  <Icon><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /><rect x="8.5" y="8.5" width="7" height="7" rx="1" /></Icon>
);
export const CentreIcon = () => (
  <Icon><circle cx="12" cy="12" r="6.5" /><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" /></Icon>
);
export const MapIcon = () => (
  <Icon><rect x="3.5" y="5" width="17" height="14" rx="2" /><rect x="11" y="10" width="6" height="5" rx="0.8" /></Icon>
);
export const ExitIcon = () => (
  <Icon><path d="M9 5H5v14h4M14 8l4 4-4 4M18 12H9" /></Icon>
);

/** Four little page diagrams: continuous / paged, vertical / horizontal. */
export const ScrollModeIcon = ({ mode }: { mode: string }) => {
  const h = mode === 'horizontal' || mode === 'hpaged';
  const paged = mode === 'vpaged' || mode === 'hpaged';
  return (
    <Icon>
      {h ? <>
        <rect x={paged ? 7.5 : 3} y="6" width="9" height="12" rx="1" />
        {!paged && <rect x="14" y="6" width="7" height="12" rx="1" strokeDasharray="2 2" />}
        {paged && <path d="M4 12h1.5M18.5 12H20" />}
      </> : <>
        <rect x="6" y={paged ? 6 : 3} width="12" height="9" rx="1" />
        {!paged && <rect x="6" y="14" width="12" height="7" rx="1" strokeDasharray="2 2" />}
        {paged && <path d="M12 3.5V5M12 17v1.5" />}
      </>}
    </Icon>
  );
};
