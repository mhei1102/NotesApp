/**
 * Dock tool registry: every button the dock can show, in one place.
 *
 * - The key is a `DockId` (toolPins.ts). Pin order, the default pins and which tools leave first
 *   on a narrow screen (PRIORITY) live in toolPins.ts, which is pure and tested.
 * - `label` comes from strings.ts; `icon` draws the button (the shape tool shows the current kind).
 * - `tool` is the engine tool the button selects; null means an action button (`action`: image file picker, sticky note, table)
 *   or, with `toggle`, an overlay switched on and off (ruler, zoom window).
 *
 * To add a tool: add its id to DockId, DOCK_IDS and PRIORITY in toolPins.ts, then an entry here.
 */
import type { ReactNode } from 'react';
import type { Tool } from '../../ink';
import type { ShapeKind } from '../../model/types';
import { RulerIcon, ZoomWinIcon } from '../b10Icons';
import { PencilIcon } from '../editIcons';
import { EraserIcon, HighlighterIcon, PenIcon } from '../icons';
import { StickyIcon, TableIcon } from '../richIcons';
import { S } from '../strings';
import { ImageIcon, LaserIcon, LassoIcon, ShapeIcon, TapeIcon, TextIcon } from '../toolIcons';
import type { DockId } from './toolPins';
import { ElementsIcon, TextSelectIcon } from '../b11Icons';
import { MicIcon, TimerIcon } from '../b12Icons';

export interface DockTool { label: string; icon: (shape: ShapeKind) => ReactNode; tool: Tool | null; toggle?: Toggle; action?: DockAction }
/** Buttons that act at once: file picker, drop a sticky note, table size picker. */
export type DockAction = 'image' | 'sticky' | 'table' | 'elements' | 'record' | 'timer';
/** Overlays switched on and off from the dock (they stay while other tools are used). */
export type Toggle = 'ruler' | 'zoom';

export const TOOL_REGISTRY: Record<DockId, DockTool> = {
  pen: { label: S.pen, icon: () => <PenIcon />, tool: 'pen' },
  pencil: { label: S.pencil, icon: () => <PencilIcon />, tool: 'pencil' },
  highlighter: { label: S.highlighter, icon: () => <HighlighterIcon />, tool: 'highlighter' },
  eraser: { label: S.eraser, icon: () => <EraserIcon />, tool: 'eraser' },
  lasso: { label: S.lasso, icon: () => <LassoIcon />, tool: 'lasso' },
  shape: { label: S.shape, icon: (k) => <ShapeIcon kind={k} />, tool: 'shape' },
  text: { label: S.text, icon: () => <TextIcon />, tool: 'text' },
  image: { label: S.image, icon: () => <ImageIcon />, tool: null, action: 'image' },
  tape: { label: S.tape, icon: () => <TapeIcon />, tool: 'tape' },
  laser: { label: S.laser, icon: () => <LaserIcon />, tool: 'laser' },
  ruler: { label: S.ruler, icon: () => <RulerIcon />, tool: null, toggle: 'ruler' },
  zoom: { label: S.zoomWindow, icon: () => <ZoomWinIcon />, tool: null, toggle: 'zoom' },
  sticky: { label: S.rich.sticky, icon: () => <StickyIcon />, tool: null, action: 'sticky' },
  table: { label: S.rich.table, icon: () => <TableIcon />, tool: null, action: 'table' },
  textselect: { label: S.selectText, icon: () => <TextSelectIcon />, tool: 'textselect' },
  elements: { label: S.elements, icon: () => <ElementsIcon />, tool: null, action: 'elements' },
  record: { label: S.record, icon: () => <MicIcon />, tool: null, action: 'record' },
  timer: { label: S.timer, icon: () => <TimerIcon />, tool: null, action: 'timer' },
};
