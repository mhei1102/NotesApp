/** Link between the open rich-text editor and the options row: current styles out, commands in. */
import type { Para, RunStyle } from '../../model/rich';
import type { TextStyle } from '../../model/types';

export interface RichState {
  /** Style at the caret / start of the selection. */
  style: RunStyle;
  para: Omit<Para, 'runs'>;
  range: boolean;
  strikeDone: boolean;
  base: TextStyle;
}

export type RichCmd =
  | { k: 'toggle'; key: 'b' | 'i' | 'u' | 's' }
  | { k: 'style'; patch: RunStyle }
  | { k: 'para'; patch: Partial<Omit<Para, 'runs'>> }
  | { k: 'indent'; d: number }
  | { k: 'strikeDone' };

let state: RichState | null = null;
let handler: ((c: RichCmd) => void) | null = null;
const fns = new Set<(s: RichState | null) => void>();

export const richBus = {
  get: () => state,
  set(s: RichState | null) { state = s; fns.forEach((fn) => fn(s)); },
  on(fn: (s: RichState | null) => void) { fns.add(fn); fn(state); return () => { fns.delete(fn); }; },
  handle(h: ((c: RichCmd) => void) | null) { handler = h; },
  run(c: RichCmd) { handler?.(c); },
};
