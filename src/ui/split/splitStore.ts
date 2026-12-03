/** Split view state for the app (persisted in `meta` 'split'), plus the shared tool of both panes. */
import { useSyncExternalStore } from 'react';
import type { ShapeKind } from '../../model/types';
import type { Tool } from '../../ink';
import type { Repo } from '../../store';
import { normalizeSplit, splitReducer, type SplitAction, type SplitState } from './splitState';

let state: SplitState | null = null;
let repo: Repo | null = null;
const fns = new Set<() => void>();

export const split = {
  async load(r: Repo): Promise<void> {
    repo = r;
    state = normalizeSplit(await r.meta('split').catch(() => undefined));
  },
  get: () => state,
  dispatch(a: SplitAction): SplitState | null {
    const next = splitReducer(state, a);
    if (next === state) return state;
    state = next;
    fns.forEach((f) => f());
    void repo?.setMeta('split', state).catch(() => undefined);
    return state;
  },
};

const subscribe = (f: () => void) => { fns.add(f); return () => { fns.delete(f); }; };
export const useSplit = () => useSyncExternalStore(subscribe, () => state);

/** Tool and shape: one choice for both panes (and kept when switching notebooks). */
let tools = { tool: 'pen' as Tool, shape: 'rect' as ShapeKind };
const toolFns = new Set<() => void>();
export const sharedTools = {
  get: () => tools,
  set(patch: Partial<typeof tools>): void {
    if (Object.entries(patch).every(([k, v]) => tools[k as keyof typeof tools] === v)) return;
    tools = { ...tools, ...patch };
    toolFns.forEach((f) => f());
  },
};
const subTools = (f: () => void) => { toolFns.add(f); return () => { toolFns.delete(f); }; };
export const useSharedTools = () => useSyncExternalStore(subTools, () => tools);
