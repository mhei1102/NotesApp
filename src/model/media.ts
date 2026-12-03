/** Audio clips and flashcard study state (pure types). */

/** One finished recording of a notebook; its audio bytes are an Asset of kind 'audio'. */
export interface Clip {
  id: string;
  notebookId: string;
  name: string;
  assetId: string;
  /** Wall-clock start (ms since epoch). */
  startedAt: number;
  durationMs: number;
  mime: string;
  updatedAt: number;
  deletedAt?: number;
}

/** A piece of a recording in progress (written every few seconds, assembled on stop or recovery). */
export interface RecChunk {
  id: string;
  clipId: string;
  notebookId: string;
  seq: number;
  blob: Blob;
  mime: string;
  startedAt: number;
  /** Clip time (ms) at the end of this piece. */
  t: number;
  /** Wall-clock write time. */
  at: number;
}

/** Spaced-repetition state of one flashcard page. `due` is a day number (see study/days.ts). */
export interface CardState {
  pageId: string;
  ease: number;
  intervalDays: number;
  due: number;
  reps: number;
  lapses: number;
  /** Wall-clock time of the last rating. */
  last: number;
  /** Learning step (0 = graduated / review). */
  step?: number;
}

/** Study record of a notebook (id = notebook id). */
export interface StudyRecord {
  id: string;
  notebookId: string;
  cards: Record<string, CardState>;
  /** Reviews per day number (kept for the last 60 days). */
  days: Record<string, number>;
  options?: StudyOptions;
  updatedAt: number;
  deletedAt?: number;
}

export type StudyOrder = 'due' | 'shuffle' | 'page';
export interface StudyOptions { order: StudyOrder; newPerSession: number; all: boolean }
export const DEFAULT_STUDY_OPTIONS: StudyOptions = { order: 'due', newPerSession: 20, all: false };
