/** Notebooks unlocked in this app run (forgotten on reload or "lock now"). */
import type { Notebook } from '../model/types';

const open = new Set<string>();
const fns = new Set<() => void>();
const emit = () => fns.forEach((f) => f());

export const unlockSession = (id: string) => { open.add(id); emit(); };
export const lockAllNow = () => { open.clear(); emit(); };
export const unlockedCount = () => open.size;
/** Password-locked and not yet unlocked this session. */
export const isSealed = (nb: Pick<Notebook, 'id' | 'lock'>) => !!nb.lock && !open.has(nb.id);
export function onLockSession(fn: () => void): () => void {
  fns.add(fn);
  return () => { fns.delete(fn); };
}
