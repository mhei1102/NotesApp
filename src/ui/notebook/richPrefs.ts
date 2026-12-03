/** Saved rich-text preferences (meta key): default box frame, up to 6 saved styles, last sticky note. */
import type { BoxStyle, NoteShape } from '../../model/rich';
import type { TextStyle } from '../../model/types';

export const RICH_PREFS_KEY = 'richPrefs';
export const MAX_SAVED = 6;

export interface SavedStyle { style: Partial<TextStyle>; box?: BoxStyle }
export interface RichPrefs { box?: BoxStyle; style?: Partial<TextStyle>; saved: SavedStyle[]; note: { color: string; shape: NoteShape } }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const SHAPES: NoteShape[] = ['square', 'wide', 'tall'];

export function normalizeRichPrefs(raw: unknown, defColor: string): RichPrefs {
  const r = isObj(raw) ? raw : {};
  const saved = Array.isArray(r.saved) ? r.saved.filter((s): s is SavedStyle => isObj(s) && isObj(s.style)).slice(-MAX_SAVED) : [];
  const n = isObj(r.note) ? r.note : {};
  return {
    box: isObj(r.box) ? (r.box as BoxStyle) : undefined,
    style: isObj(r.style) ? (r.style as Partial<TextStyle>) : undefined,
    saved,
    note: { color: typeof n.color === 'string' ? n.color : defColor, shape: SHAPES.includes(n.shape as NoteShape) ? (n.shape as NoteShape) : 'square' },
  };
}

/** Text style fields a saved style keeps (not size of the box or position). */
export function styleOf(t: TextStyle): Partial<TextStyle> {
  const { font, fontSize, color, bold, italic, bg, align } = t;
  return { font, fontSize, color, bold, italic, bg, align };
}

/** Add a saved style; when full, the oldest goes. Same style twice is kept once. */
export function addSaved(list: SavedStyle[], s: SavedStyle): SavedStyle[] {
  const key = JSON.stringify(s);
  const out = list.filter((x) => JSON.stringify(x) !== key);
  out.push(s);
  return out.slice(-MAX_SAVED);
}
