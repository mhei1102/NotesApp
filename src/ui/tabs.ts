/** Open-notebook tabs: pure state (order, active tab, least-recently-used cap). */

export const MAX_TABS = 8;

export interface TabsState {
  ids: string[];
  active: string | null;
  /** Last time each tab was active (for the LRU cap). */
  used: Record<string, number>;
}

export const EMPTY_TABS: TabsState = { ids: [], active: null, used: {} };

/** Opens (or re-activates) `id`; a 9th tab closes the least recently used other tab. */
export function openTab(s: TabsState, id: string, now: number): TabsState {
  let ids = s.ids.includes(id) ? s.ids : [...s.ids, id];
  const used = { ...s.used, [id]: now };
  while (ids.length > MAX_TABS) {
    const victim = ids.filter((x) => x !== id).reduce((a, b) => ((used[a] ?? 0) <= (used[b] ?? 0) ? a : b));
    ids = ids.filter((x) => x !== victim);
    delete used[victim];
  }
  return { ids, active: id, used };
}

/** Closes `id`. When it was active, the tab to its right (else left) becomes active. */
export function closeTab(s: TabsState, id: string): TabsState {
  const i = s.ids.indexOf(id);
  if (i < 0) return s;
  const ids = s.ids.filter((x) => x !== id);
  const used = { ...s.used };
  delete used[id];
  const active = s.active === id ? (ids[i] ?? ids[i - 1] ?? null) : s.active;
  return { ids, active, used };
}

/** Drops tabs whose notebook is gone or in the trash. */
export function pruneTabs(s: TabsState, valid: ReadonlySet<string>): TabsState {
  return s.ids.filter((id) => !valid.has(id)).reduce(closeTab, s);
}

export function moveTab(s: TabsState, from: number, to: number): TabsState {
  const ids = [...s.ids];
  const [x] = ids.splice(from, 1);
  if (x === undefined) return s;
  ids.splice(Math.max(0, Math.min(to, ids.length)), 0, x);
  return { ...s, ids };
}

/** Accepts whatever was stored (older or damaged data gives an empty strip). */
export function normalizeTabs(v: unknown): TabsState {
  const x = v as Partial<TabsState> | undefined;
  if (!x || !Array.isArray(x.ids)) return EMPTY_TABS;
  const ids = [...new Set(x.ids.filter((i): i is string => typeof i === 'string'))].slice(0, MAX_TABS);
  const used: Record<string, number> = {};
  for (const id of ids) used[id] = Number(x.used?.[id]) || 0;
  return { ids, active: typeof x.active === 'string' && ids.includes(x.active) ? x.active : null, used };
}
