/**
 * App preferences (appearance, toolbar position, hand, gestures). Kept in IndexedDB meta `appPrefs`
 * and mirrored in localStorage so the theme is right before the database opens.
 */
import { useSyncExternalStore } from 'react';
import { DEFAULT_GESTURES, type GestureSettings } from '../ink/gestureprefs';
import { asScrollMode, type ScrollMode } from '../ink/paging';
import type { Repo } from '../store';
import { applyTheme, onSystemTheme, type Appearance, type Theme } from './theme';

export interface AppPrefs {
  appearance: Appearance;
  dock: 'top' | 'bottom';
  leftHanded: boolean;
  gestures: GestureSettings;
  /** Scroll mode of notebooks that have none of their own. */
  scroll: ScrollMode;
}
export const DEFAULT_APP_PREFS: AppPrefs = { appearance: 'system', dock: 'top', leftHanded: false, gestures: DEFAULT_GESTURES, scroll: 'vertical' };

const KEY = 'appPrefs';

/** Known fields only; anything missing or wrong falls back to the default. */
export function normalizePrefs(raw: unknown): AppPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppPrefs>;
  const g = (r.gestures && typeof r.gestures === 'object' ? r.gestures : {}) as Partial<GestureSettings>;
  const gestures = { ...DEFAULT_GESTURES };
  for (const k of Object.keys(gestures) as (keyof GestureSettings)[]) if (typeof g[k] === 'boolean') gestures[k] = g[k]!;
  return {
    appearance: r.appearance === 'light' || r.appearance === 'dark' ? r.appearance : 'system',
    dock: r.dock === 'bottom' ? 'bottom' : 'top',
    leftHanded: r.leftHanded === true,
    gestures,
    scroll: asScrollMode(r.scroll) ?? 'vertical',
  };
}

function readLocal(): AppPrefs {
  try { return normalizePrefs(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return DEFAULT_APP_PREFS; }
}

let prefs: AppPrefs = DEFAULT_APP_PREFS;
let theme: Theme = 'light';
let repo: Repo | null = null;
const subs = new Set<() => void>();

function apply(): void {
  theme = applyTheme(prefs.appearance);
  const d = document.documentElement.dataset;
  d.dock = prefs.dock;
  d.hand = prefs.leftHanded ? 'left' : 'right';
  subs.forEach((fn) => fn());
}

/** Before the first render: local copy, then the database copy once it is open. */
export function startPrefs(): void {
  prefs = readLocal();
  apply();
  onSystemTheme(() => { if (prefs.appearance === 'system') apply(); });
}
export async function loadPrefs(r: Repo): Promise<void> {
  repo = r;
  const stored = await r.meta<AppPrefs>(KEY);
  if (stored) { prefs = normalizePrefs(stored); apply(); }
}

export function setAppPrefs(patch: Partial<AppPrefs>): void {
  prefs = normalizePrefs({ ...prefs, ...patch });
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage blocked: this session only */ }
  void repo?.setMeta(KEY, prefs);
  apply();
}

const subscribe = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
export const useAppPrefs = (): AppPrefs => useSyncExternalStore(subscribe, () => prefs);
export const appPrefs = (): AppPrefs => prefs;
/** Light or dark right now (the canvas desk follows it). */
export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => theme);
