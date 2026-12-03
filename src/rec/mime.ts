/** Recording format choice and availability checks (pure; the browser bits are passed in). */

/** Safari records AAC in MP4; the others Opus in WebM. Falls back to whatever the browser takes. */
export function pickMime(isSupported: (m: string) => boolean, preferMp4: boolean): string {
  const order = preferMp4
    ? ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  for (const m of order) {
    try { if (isSupported(m)) return m; } catch { /* treat as unsupported */ }
  }
  return ''; // let the recorder choose
}

/** Safari (including iPad, which reports itself as a Mac) but not Chrome/Edge/Firefox on iOS. */
export const isSafariUa = (ua: string) => /safari/i.test(ua) && !/chrome|chromium|crios|fxios|edg|android/i.test(ua);

export type RecUnavailable = 'insecure' | 'unsupported';

export interface RecEnv {
  secure: boolean;
  getUserMedia?: (c: MediaStreamConstraints) => Promise<MediaStream>;
  MediaRecorder?: MediaRecorderCtor;
  preferMp4: boolean;
}

export interface MediaRecorderLike {
  state: 'inactive' | 'recording' | 'paused';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  onerror: ((e: unknown) => void) | null;
  start(timeslice?: number): void;
  stop(): void;
  pause(): void;
  resume(): void;
  requestData(): void;
}
export interface MediaRecorderCtor {
  new (stream: MediaStream, o?: { mimeType?: string; audioBitsPerSecond?: number }): MediaRecorderLike;
  isTypeSupported?(m: string): boolean;
}

/** Why recording cannot start here, or null. Plain-http LAN addresses have no `mediaDevices`. */
export function unavailable(env: RecEnv): RecUnavailable | null {
  if (!env.getUserMedia) return env.secure ? 'unsupported' : 'insecure';
  if (!env.MediaRecorder) return 'unsupported';
  return null;
}

/** The real browser environment. */
export function browserEnv(): RecEnv {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  const MR = typeof MediaRecorder !== 'undefined' ? (MediaRecorder as unknown as MediaRecorderCtor) : undefined;
  return {
    secure: typeof isSecureContext === 'boolean' ? isSecureContext : true,
    getUserMedia: md?.getUserMedia ? (c) => md.getUserMedia(c) : undefined,
    MediaRecorder: MR,
    preferMp4: typeof navigator !== 'undefined' && isSafariUa(navigator.userAgent),
  };
}
