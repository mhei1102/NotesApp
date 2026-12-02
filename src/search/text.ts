/** Pure text search: case-insensitive substring (works for CJK), snippets, result cap. */

export const RESULT_CAP = 200;

/** Lower-cased for matching. Length-preserving for the scripts we care about. */
export const fold = (s: string) => s.toLowerCase();

/** Start offsets of every (non-overlapping) occurrence of `q` in `text`. */
export function findAll(text: string, q: string, limit = Infinity): number[] {
  const needle = fold(q.trim());
  if (!needle) return [];
  const hay = fold(text);
  if (hay.length !== text.length) return []; // folding changed lengths: offsets would lie
  const out: number[] = [];
  for (let i = hay.indexOf(needle); i >= 0 && out.length < limit; i = hay.indexOf(needle, i + needle.length)) out.push(i);
  return out;
}

export interface Snippet { before: string; match: string; after: string }

/** About `context` characters either side of the match, on one line, with ellipses when cut. */
export function snippet(text: string, start: number, len: number, context = 24): Snippet {
  const flat = (s: string) => s.replace(/\s+/g, ' ');
  const a = Math.max(0, start - context), b = Math.min(text.length, start + len + context);
  return {
    before: (a > 0 ? '…' : '') + flat(text.slice(a, start)).trimStart(),
    match: flat(text.slice(start, start + len)),
    after: flat(text.slice(start + len, b)).trimEnd() + (b < text.length ? '…' : ''),
  };
}
