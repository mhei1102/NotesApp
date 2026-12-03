/**
 * One global net for uncaught errors and unhandled promise rejections: logs them and lets the
 * App show its small notice. Benign browser noise (ResizeObserver loop, aborted media play) is ignored.
 */
const fns = new Set<() => void>();
let installed = false;

export function onCrash(fn: () => void): () => void { fns.add(fn); return () => { fns.delete(fn); }; }

export function isNoise(reason: unknown): boolean {
  const name = (reason as { name?: string } | null)?.name ?? '';
  const msg = String((reason as { message?: string } | null)?.message ?? reason ?? '');
  return name === 'AbortError' || name === 'NotAllowedError' || /ResizeObserver loop/.test(msg);
}

export function installCrashHandler(w: Window = window): void {
  if (installed) return;
  installed = true;
  const hit = (reason: unknown) => {
    if (isNoise(reason)) return;
    console.error('[notes] unexpected', reason);
    fns.forEach((fn) => fn());
  };
  w.addEventListener('error', (e) => { if (e.error || e.message) hit(e.error ?? e.message); });
  w.addEventListener('unhandledrejection', (e) => hit(e.reason));
}
