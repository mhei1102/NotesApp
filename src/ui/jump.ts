/** A pending "open this notebook at this search hit" from the library (kept out of the URL). */
export interface Jump { nbId: string; pageId: string; query: string }

let pending: Jump | null = null;
export const setJump = (j: Jump) => { pending = j; };
/** Left in place until `clearJump` so a StrictMode re-run of the loader still sees it. */
export const peekJump = (nbId: string): Jump | null => (pending?.nbId === nbId ? pending : null);
export const clearJump = () => { pending = null; };
