/** The tab strip's state, shared by every screen and persisted in `meta` ('tabs'). */
import { useSyncExternalStore } from 'react';
import type { Repo } from '../store';
import { closeTab, EMPTY_TABS, normalizeTabs, openTab, pruneTabs, type TabsState } from './tabs';

let state: TabsState = EMPTY_TABS;
let repo: Repo | null = null;
const titles = new Map<string, string>();
/** Folder of the open notebook (the home button returns there). */
let home: string | null = null;
const fns = new Set<() => void>();
let snapshot = { state, titles: new Map(titles) };

function set(next: TabsState, persist = true): void {
  state = next;
  snapshot = { state, titles: new Map(titles) };
  fns.forEach((f) => f());
  if (persist) void repo?.setMeta('tabs', state).catch(() => undefined);
}

export const tabs = {
  async load(r: Repo): Promise<void> {
    repo = r;
    set(normalizeTabs(await r.meta('tabs').catch(() => undefined)), false);
  },
  open(id: string, title?: string): void {
    if (title !== undefined) titles.set(id, title);
    set(openTab(state, id, Date.now()));
  },
  close(id: string): TabsState { set(closeTab(state, id)); return state; },
  prune(valid: ReadonlySet<string>): void {
    const next = pruneTabs(state, valid);
    if (next !== state) set(next);
  },
  setTitle(id: string, title: string): void {
    if (titles.get(id) === title) return;
    titles.set(id, title);
    set(state, false);
  },
  get: () => state,
  setHome(folderId: string | null): void { home = folderId; },
  home: () => home,
};

const subscribe = (f: () => void) => { fns.add(f); return () => { fns.delete(f); }; };
export function useTabs(): { state: TabsState; titles: Map<string, string> } {
  return useSyncExternalStore(subscribe, () => snapshot);
}
