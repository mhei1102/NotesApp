/**
 * Recorder state machine over MediaRecorder: idle → starting → recording ⇄ paused → stopping → idle.
 * Chunks are persisted every `timeslice` ms (a crash loses at most the last one); stop joins them
 * into one clip. Browser objects come in through `env`, so tests use fakes.
 */
import type { Clip, RecChunk } from '../model/media';
import type { FinishMeta } from '../store/clips';
import { uuid } from '../model/ids';
import { pickMime, unavailable, type MediaRecorderLike, type RecEnv, type RecUnavailable } from './mime';

export type RecState = 'idle' | 'starting' | 'recording' | 'paused' | 'stopping';
export type RecError = RecUnavailable | 'denied' | 'failed';

export interface RecorderDeps {
  env: RecEnv;
  putChunk(c: RecChunk): Promise<void>;
  finish(m: FinishMeta): Promise<Clip | null>;
  now?: () => number;
  newId?: () => string;
  timeslice?: number;
}

const BITRATE = 64_000;

export class Recorder {
  state: RecState = 'idle';
  clipId: string | null = null;
  notebookId = '';
  name = '';
  mime = '';
  startedAt = 0;
  stream: MediaStream | null = null;
  /** Called on every state change. */
  onChange: (() => void) | null = null;
  private mr: MediaRecorderLike | null = null;
  private seq = 0;
  private chain: Promise<void> = Promise.resolve();
  private pausedTotal = 0;
  private pausedAt = 0;
  private endAt = 0;
  private readonly now: () => number;

  constructor(private d: RecorderDeps) { this.now = d.now ?? Date.now; }

  get active(): boolean { return this.state === 'recording' || this.state === 'paused'; }

  /** Clip time in ms (pauses excluded). */
  clipTime(): number {
    if (this.state === 'idle' || this.state === 'starting') return 0;
    const at = this.endAt || (this.state === 'paused' ? this.pausedAt : this.now());
    return Math.max(0, at - this.startedAt - this.pausedTotal);
  }

  private set(s: RecState): void { this.state = s; this.onChange?.(); }

  async start(notebookId: string, name: string): Promise<RecError | null> {
    if (this.state !== 'idle') return null;
    const env = this.d.env;
    const why = unavailable(env);
    if (why) return why;
    this.set('starting');
    let stream: MediaStream;
    try {
      stream = await env.getUserMedia!({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      this.set('idle');
      const n = (e as { name?: string })?.name;
      return n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError' ? 'denied' : 'failed';
    }
    const MR = env.MediaRecorder!;
    const want = pickMime((m) => MR.isTypeSupported?.(m) ?? false, env.preferMp4);
    let mr: MediaRecorderLike;
    try {
      mr = new MR(stream, { ...(want ? { mimeType: want } : {}), audioBitsPerSecond: BITRATE });
    } catch {
      try { mr = new MR(stream); } catch { stopTracks(stream); this.set('idle'); return 'failed'; }
    }
    Object.assign(this, {
      mr, stream, notebookId, name, mime: mr.mimeType || want || 'audio/webm', clipId: (this.d.newId ?? newIdFallback)(),
      seq: 0, pausedTotal: 0, pausedAt: 0, endAt: 0, chain: Promise.resolve(),
    });
    mr.ondataavailable = (e) => this.store(e.data);
    mr.onerror = () => { void this.stop(); };
    this.startedAt = this.now();
    try { mr.start(this.d.timeslice ?? 4000); } catch { stopTracks(stream); this.reset(); return 'failed'; }
    this.set('recording');
    return null;
  }

  private store(data: Blob): void {
    if (!data || data.size === 0 || !this.clipId) return;
    const c: RecChunk = {
      id: `${this.clipId}:${this.seq}`, clipId: this.clipId, notebookId: this.notebookId, seq: this.seq++, blob: data,
      mime: this.mime, startedAt: this.startedAt, t: this.clipTime(), at: this.now(),
    };
    this.chain = this.chain.then(() => this.d.putChunk(c)).catch(() => undefined);
  }

  pause(): void {
    if (this.state !== 'recording' || !this.mr) return;
    try { this.mr.pause(); } catch { return; }
    this.pausedAt = this.now();
    this.set('paused');
  }

  resume(): void {
    if (this.state !== 'paused' || !this.mr) return;
    try { this.mr.resume(); } catch { return; }
    this.pausedTotal += this.now() - this.pausedAt;
    this.pausedAt = 0;
    this.set('recording');
  }

  /** Ask for the data so far (page hiding: the last few seconds land on disk). */
  flushNow(): void { try { if (this.active) this.mr?.requestData(); } catch { /* ignore */ } }

  /** Stops, waits for the last chunk, and saves the clip. */
  async stop(): Promise<Clip | null> {
    if (!this.active || !this.mr) return null;
    const mr = this.mr;
    if (this.state === 'paused') { this.pausedTotal += this.now() - this.pausedAt; this.pausedAt = 0; }
    this.endAt = this.now();
    this.set('stopping');
    await new Promise<void>((res) => {
      const timer = setTimeout(res, 3000);
      mr.onstop = () => { clearTimeout(timer); res(); };
      try { mr.stop(); } catch { clearTimeout(timer); res(); }
    });
    await this.chain;
    if (this.stream) stopTracks(this.stream);
    const meta = { clipId: this.clipId!, notebookId: this.notebookId, name: this.name, startedAt: this.startedAt, durationMs: this.clipTime(), mime: this.mime };
    let clip: Clip | null = null;
    try { clip = await this.d.finish(meta); } catch { clip = null; /* chunks stay: recovered next launch */ }
    this.reset();
    return clip;
  }

  private reset(): void {
    Object.assign(this, { mr: null, stream: null, clipId: null, endAt: 0, pausedAt: 0, pausedTotal: 0 });
    this.set('idle');
  }
}

function stopTracks(s: MediaStream): void { try { s.getTracks().forEach((t) => t.stop()); } catch { /* fake stream */ } }

const newIdFallback = () => uuid();
