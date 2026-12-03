/** Icons for elements, links and text selection (batch 11). */
import { Icon } from './icons';

export const ElementsIcon = () => (
  <Icon>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
    <circle cx="17" cy="7" r="3.5" />
    <path d="M7 13.5l3.8 7H3.2z" />
    <path d="M14 14h6.5v6.5H14z" strokeDasharray="1.8 1.6" />
  </Icon>
);
export const TextSelectIcon = () => (
  <Icon>
    <path d="M4 6h9M4 10h12M4 14h7" />
    <rect x="9.5" y="12" width="9" height="5" rx="1" fill="currentColor" fillOpacity="0.18" stroke="none" />
    <path d="M18.5 10.5v8M17 10.5h3M17 18.5h3" />
  </Icon>
);
export const LinkIcon = () => (
  <Icon>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" />
  </Icon>
);
export const BackIcon = () => (
  <Icon>
    <path d="M10 6l-6 6 6 6M4.5 12H20" />
  </Icon>
);
