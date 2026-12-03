/**
 * One open document shown in two views (split view, same notebook twice): both engines use the
 * same History (so the same page objects and one undo stack) and tell each other about changes.
 */
import { History, type Change } from './history';
import type { Page } from './types';

export interface SharedDoc {
  history: History;
  /** Every engine on this document; `from` is the engine that made the change. */
  peers: Set<(c: Change, from: unknown) => void>;
}

export function createSharedDoc(pages: Page[]): SharedDoc {
  return { history: new History(pages), peers: new Set() };
}
