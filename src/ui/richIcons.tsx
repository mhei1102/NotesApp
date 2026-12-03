/** Icons for batch 10c (sticky notes, tables, rich-text paragraph controls). Own drawings, 24-unit grid. */
import { Icon } from './icons';

export const StickyIcon = () => (
  <Icon>
    <path d="M5 4.5h14v9.5l-5.5 5.5H5z" />
    <path d="M19 14h-5.5v5.5" />
  </Icon>
);

export const TableIcon = () => (
  <Icon>
    <rect x="4" y="5" width="16" height="14" rx="1.5" />
    <path d="M4 10h16M4 14.5h16M10 5v14M15 5v14" />
  </Icon>
);

export const BulletIcon = () => (
  <Icon>
    <circle cx="5.5" cy="7" r="1" /><circle cx="5.5" cy="12" r="1" /><circle cx="5.5" cy="17" r="1" />
    <path d="M9.5 7H20M9.5 12H20M9.5 17H20" />
  </Icon>
);

export const NumberIcon = () => (
  <Icon>
    <path d="M4.5 5.5l1.5-1v5M4 13.5c.3-.8 1-1.2 1.8-1.2 1 0 1.6.6 1.6 1.4 0 1.2-2.6 2.2-3.2 3.8h3.4" />
    <path d="M10.5 7H20M10.5 12H20M10.5 17H20" />
  </Icon>
);

export const CheckListIcon = () => (
  <Icon>
    <rect x="3.5" y="4.5" width="5" height="5" rx="1" /><path d="M4.8 7l1.1 1.1 1.9-2.2" />
    <rect x="3.5" y="14.5" width="5" height="5" rx="1" />
    <path d="M11.5 7H20M11.5 17H20" />
  </Icon>
);

export const IndentIcon = ({ out }: { out?: boolean }) => (
  <Icon>
    <path d="M4 5h16M11 10h9M11 14h9M4 19h16" />
    <path d={out ? 'M7.5 9.5L4.5 12l3 2.5' : 'M4.5 9.5l3 2.5-3 2.5'} />
  </Icon>
);

export const LineHeightIcon = () => (
  <Icon>
    <path d="M10.5 6H20M10.5 12H20M10.5 18H20" />
    <path d="M6 4v16M4 6.5L6 4l2 2.5M4 17.5L6 20l2-2.5" />
  </Icon>
);

export const PinIcon = () => (
  <Icon>
    <path d="M9 4h6l-1 5 3 3H7l3-3z" />
    <path d="M12 12v8" />
  </Icon>
);
