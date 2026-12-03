/** A pending "open this notebook at this search hit" from the library (kept out of the URL). */
export interface Jump { nbId: string; pageId: string; query: string }

let pending: Jump | null = null;
export const setJump = (j: Jump) => { pending = j; };
/** Left in place until `clearJump` so a StrictMode re-run of the loader still sees it. */
export const peekJump = (nbId: string): Jump | null => (pending?.nbId === nbId ? pending : null);
export const clearJump = () => { pending = null; };

/** Where a page link was followed from (another notebook): offered as a "back" chip once there. */
export interface BackTo { nbId: string; pageId: string; n: number }
let back: (BackTo & { t: number }) | null = null;
export const setBack = (b: BackTo | null) => { back = b && { ...b, t: Date.now() }; };
/** The chip for a notebook opened within a few seconds of following the link (StrictMode-safe: not cleared). */
export const peekBack = (nbId: string): BackTo | null => (back && back.nbId !== nbId && Date.now() - back.t < 5000 ? back : null);
