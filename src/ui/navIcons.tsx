/** Icons for tabs, navigation panel, find, lock and settings. */
import { Icon } from './icons';

export const HomeIcon = () => (
  <Icon><path d="M4 11l8-6.5 8 6.5" /><path d="M6.5 9.5V19h11V9.5" /></Icon>
);
export const CloseIcon = () => (
  <Icon><path d="M7 7l10 10M17 7L7 17" /></Icon>
);
export const SidebarIcon = () => (
  <Icon><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M9.5 5v14" /></Icon>
);
export const GridIcon = () => (
  <Icon><rect x="5" y="4" width="6" height="7.5" rx="1" /><rect x="13" y="4" width="6" height="7.5" rx="1" /><rect x="5" y="13.5" width="6" height="7" rx="1" /><rect x="13" y="13.5" width="6" height="7" rx="1" /></Icon>
);
export const ListIcon = () => (
  <Icon><path d="M9 7h11M9 12h11M12 17h8" /><circle cx="5" cy="7" r="0.6" fill="currentColor" /><circle cx="5" cy="12" r="0.6" fill="currentColor" /><circle cx="8" cy="17" r="0.6" fill="currentColor" /></Icon>
);
export const LockIcon = ({ locked }: { locked: boolean }) => (
  <Icon>
    <rect x="5.5" y="10.5" width="13" height="9" rx="2" />
    <path d={locked ? 'M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5' : 'M8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2'} />
  </Icon>
);
export const ChevronIcon = ({ up }: { up?: boolean }) => (
  <Icon><path d={up ? 'M6 14.5l6-6 6 6' : 'M6 9.5l6 6 6-6'} /></Icon>
);
export const GearIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6" />
  </Icon>
);
export const GripIcon = () => (
  <Icon><path d="M9 7h.01M15 7h.01M9 12h.01M15 12h.01M9 17h.01M15 17h.01" strokeWidth="2.6" /></Icon>
);
export const BackupIcon = () => (
  <Icon><path d="M12 15V4.5M8 8.5l4-4 4 4" /><path d="M5 13.5V18a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18v-4.5" /></Icon>
);
export const RestoreFileIcon = () => (
  <Icon><path d="M12 4.5V15M8 11l4 4 4-4" /><path d="M5 13.5V18a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18v-4.5" /></Icon>
);
export const DiskIcon = () => (
  <Icon><ellipse cx="12" cy="6.5" rx="7" ry="2.5" /><path d="M5 6.5v11c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-11M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" /></Icon>
);
export const HandIcon = () => (
  <Icon><path d="M9 11.5V5.5a1.5 1.5 0 0 1 3 0v5M12 10V4.5a1.5 1.5 0 0 1 3 0V11M15 10.5V6.5a1.5 1.5 0 0 1 3 0v7.5a6 6 0 0 1-6 6h-.5a6 6 0 0 1-4.7-2.3L4 13.8a1.5 1.5 0 0 1 2.3-1.9L9 14.5" /></Icon>
);
export const InfoIcon = () => (
  <Icon><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.8v.01" /></Icon>
);
export const CopyToIcon = () => (
  <Icon><rect x="4" y="4" width="10" height="13" rx="1.5" /><path d="M14 13.5h6M17.5 10.5l3 3-3 3" /><path d="M8 17v2.5h9" /></Icon>
);
// batch 9b
export const QuickNoteIcon = () => (
  <Icon><path d="M6 19.5h7" /><path d="M14.5 5.5l3 3L10 16l-4 1 1-4z" /><path d="M18 14.5v5M15.5 17h5" /></Icon>
);
export const SelectIcon = () => (
  <Icon><circle cx="12" cy="12" r="8" /><path d="M8.5 12.2l2.4 2.4 4.6-5" /></Icon>
);
export const SortIcon = () => (
  <Icon><path d="M5 7h14M7.5 12h9M10 17h4" /></Icon>
);
export const ArrowIcon = ({ up }: { up: boolean }) => (
  <Icon><path d={up ? 'M12 19V5M6.5 10.5L12 5l5.5 5.5' : 'M12 5v14M6.5 13.5L12 19l5.5-5.5'} /></Icon>
);
