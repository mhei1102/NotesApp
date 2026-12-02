import type { TemplateGroup } from '../model/paper';
import { Icon } from './icons';

export const GroupIcon = ({ group }: { group: TemplateGroup | 'custom' }) => (
  <Icon>
    {group === 'music' ? <>
      <path d="M9 17V6l10-2v11" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="15" r="2" />
    </> : <>
      <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
      {group === 'writing' && <path d="M8 9h8M8 12.5h8M8 16h5" />}
      {group === 'planners' && <path d="M5 8.5h14M9.5 8.5v12M14.5 8.5v12M5 14.5h14" />}
      {group === 'custom' && <path d="M8 17l3-4 2 2.5 1.5-2L17 17M9.5 9.5h.01" />}
    </>}
  </Icon>
);

export const TurnIcon = ({ dir }: { dir: 'left' | 'right' }) => (
  <Icon>
    <g transform={dir === 'left' ? 'translate(24 0) scale(-1 1)' : undefined}>
      <rect x="4" y="9" width="10" height="12" rx="1.5" />
      <path d="M10 4.5a8 8 0 0 1 9 6.5" /><path d="M20.5 8l-1.5 3-3-1.2" />
    </g>
  </Icon>
);

export const CameraIcon = () => (
  <Icon>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
    <circle cx="12" cy="13" r="3.2" />
  </Icon>
);

export const ImagePageIcon = () => (
  <Icon>
    <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
    <path d="M7.5 16.5l3-3.5 2 2 1.5-1.5 2.5 3M9.5 8.5h.01" />
  </Icon>
);

export const PaperIcon = () => (
  <Icon>
    <rect x="5" y="3.5" width="14" height="17" rx="1.5" /><path d="M5 8h14M5 12h14M5 16h14" />
  </Icon>
);

export const SizeIcon = () => (
  <Icon>
    <rect x="3.5" y="6" width="11" height="14" rx="1.2" /><path d="M14 3.5h6.5V10M20.5 3.5L15 9" />
  </Icon>
);

export const OrientIcon = ({ landscape }: { landscape: boolean }) => (
  <Icon>{landscape ? <rect x="3" y="6.5" width="18" height="11" rx="1.5" /> : <rect x="6.5" y="3" width="11" height="18" rx="1.5" />}</Icon>
);

export const NoBgIcon = () => (
  <Icon>
    <rect x="5" y="3.5" width="14" height="17" rx="1.5" /><path d="M4 3l16 18" />
  </Icon>
);

export const PaletteIcon = () => (
  <Icon>
    <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.9 1.4-1.9-.5-1.2.3-2.3 1.6-2.3h1.8a3.7 3.7 0 0 0 3.7-3.7C20.5 7.3 16.7 3.5 12 3.5z" />
    <path d="M7.5 11h.01M10 7.5h.01M14.5 7.5h.01" />
  </Icon>
);

/** Simple line icons for folders (original drawings, 24×24). */
const FOLDER_PATHS: Record<string, string> = {
  book: 'M4 5.5c3-1.3 5.5-1 8 1 2.5-2 5-2.3 8-1V18c-3-1.3-5.5-1-8 1-2.5-2-5-2.3-8-1zM12 6.5V19',
  star: 'M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.5l-5 2.7 1-5.6-4.1-3.9 5.6-.7z',
  heart: 'M12 19.5s-7.5-4.3-7.5-9.6A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.3c0 5.3-7.5 9.6-7.5 9.6z',
  leaf: 'M5 19c0-8 5-13.5 14-14 .5 9-5 14-13 14zM5 19c3-4 6-6.5 9.5-8.5',
  bolt: 'M13.5 3L5.5 13.5h6l-1 7.5 8-10.5h-6z',
  flask: 'M9.5 3.5h5M10.5 3.5v5.5L5 18.5a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L13.5 9V3.5M7.5 14.5h9',
  note: 'M9 17.5V5.5l9-2v11.5M9 9.5l9-2M7 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  pulse: 'M3 12.5h4l2-5 3.5 10 2.5-7 1.5 2h4.5',
  bone: 'M8.5 8.5l7 7M6 4.5a2 2 0 0 1 2.5 2.5l-.6.6M4.5 6A2 2 0 0 0 7 8.5l.6-.6M18 19.5a2 2 0 0 1-2.5-2.5l.6-.6M19.5 18a2 2 0 0 0-2.5-2.5l-.6.6',
  cap: 'M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5v4.5c3 2 8 2 11 0v-4.5M21.5 9.5v5',
  cup: 'M5 8h11v6.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5zM16 9.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2M11.5 3.5v2',
  flag: 'M6 20.5V4M6 4.5c4-2 7 2 12 0v8.5c-5 2-8-2-12 0',
};

export function FolderGlyph({ id }: { id: string }) {
  const d = FOLDER_PATHS[id];
  return d ? <Icon><path d={d} /></Icon> : null;
}
