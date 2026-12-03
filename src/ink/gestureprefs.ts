/** Finger and pen gesture switches (settings), with their defaults. */
export interface GestureSettings { scribble: boolean; circleLasso: boolean; fingerTaps: boolean; doubleTap: boolean; hover: boolean }
export const DEFAULT_GESTURES: GestureSettings = { scribble: true, circleLasso: true, fingerTaps: true, doubleTap: true, hover: true };
