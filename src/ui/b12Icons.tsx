/** Icons for recording, playback, study and the timer (batch 12a). */
import { Icon } from './icons';

export const MicIcon = () => (
  <Icon>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6" />
  </Icon>
);
export const StopIcon = () => (
  <Icon><rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none" /></Icon>
);
export const PauseIcon = () => (
  <Icon><path d="M9 6v12M15 6v12" strokeWidth="2.6" /></Icon>
);
export const PlayIcon = () => (
  <Icon><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></Icon>
);
export const SkipIcon = ({ dir }: { dir: -1 | 1 }) => (
  <Icon>
    <g transform={dir < 0 ? undefined : 'translate(24 0) scale(-1 1)'}>
      <path d="M5 12a7 7 0 1 0 2.2-5.1" />
      <path d="M7.5 3v4.2H3.4" />
    </g>
    <text x="12" y="15.3" fontSize="7.2" textAnchor="middle" fill="currentColor" stroke="none" fontWeight="600">10</text>
  </Icon>
);
export const ClipsIcon = () => (
  <Icon>
    <path d="M4 7h4M4 12h4M4 17h4" />
    <path d="M12 9v6M15 6v12M18 9.5v5M21 11v2" />
  </Icon>
);
export const CardsIcon = () => (
  <Icon>
    <rect x="3.5" y="6.5" width="13" height="13" rx="2" />
    <path d="M7.5 4.5h11a2 2 0 0 1 2 2v11" />
    <path d="M3.5 13h13" strokeDasharray="1.6 1.6" />
  </Icon>
);
export const TimerIcon = () => (
  <Icon>
    <circle cx="12" cy="13.5" r="7" />
    <path d="M12 13.5V9.5M10 3h4M18.5 6.5l1.2-1.2" />
  </Icon>
);
export const BellIcon = ({ off }: { off?: boolean }) => (
  <Icon>
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    {off && <path d="M4 4l16 16" />}
  </Icon>
);
export const FollowIcon = () => (
  <Icon>
    <rect x="5" y="3.5" width="14" height="17" rx="2" />
    <path d="M12 8v7M9 12.5l3 3 3-3" />
  </Icon>
);
export const ShrinkIcon = () => (
  <Icon><path d="M5 12h14" /></Icon>
);
