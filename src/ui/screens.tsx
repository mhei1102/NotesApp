/**
 * The two big screens load as separate chunks. The one the address points at is fetched while the
 * database opens (so it shows without a blank frame); the other is fetched once the app is idle.
 */
import { lazy, type ComponentType } from 'react';

function preloadable<M, P extends object>(load: () => Promise<M>, pick: (m: M) => ComponentType<P>) {
  let ready: ComponentType<P> | null = null;
  let p: Promise<ComponentType<P>> | null = null;
  const preload = () => (p ??= load().then((m) => (ready = pick(m))));
  const Lazy = lazy(() => preload().then((c) => ({ default: c })));
  // Once loaded, render directly (React.lazy would still suspend for one tick on first use).
  const Screen = (props: P) => { const C = ready; return C ? <C {...props} /> : <Lazy {...props} />; };
  return { preload, Screen };
}

export const library = preloadable(() => import('./library/Library'), (m) => m.Library);
export const notebook = preloadable(() => import('./split/workspace'), (m) => m.NotebookScreen);
export const splitView = preloadable(() => import('./split/workspace'), (m) => m.SplitView);
