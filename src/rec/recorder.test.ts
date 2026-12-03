import { describe, expect, it } from 'vitest';
import type { RecChunk } from '../model/media';
import { memoryBackend } from '../store/backend';
import { finishClip, listClips, putChunk, recoverClips } from '../store/clips';
import { isSafariUa, pickMime, unavailable, type MediaRecorderLike, type RecEnv } from './mime';
import { Recorder } from './recorder';

/** A MediaRecorder stand-in: `emit` delivers a chunk like the timeslice would. */
class FakeMR implements MediaRecorderLike {
  static last: FakeMR | null = null;
  static supported = new Set(['audio/webm;codecs=opus']);
  static isTypeSupported = (m: string) => FakeMR.supported.has(m);
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  calls: string[] = [];
  constructor(_s: MediaStream, o?: { mimeType?: string; audioBitsPerSecond?: number }) {
    this.mimeType = o?.mimeType ?? 'audio/webm';
    this.calls.push(`new ${o?.audioBitsPerSecond}`);
    FakeMR.last = this;
  }
  emit(bytes: number[]) { this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) }); }
  start(ts?: number) { this.state = 'recording'; this.calls.push(`start ${ts}`); }
  pause() { this.state = 'paused'; this.calls.push('pause'); }
  resume() { this.state = 'recording'; this.calls.push('resume'); }
  requestData() { this.emit([9]); }
  stop() { this.state = 'inactive'; this.emit([7, 7]); setTimeout(() => this.onstop?.(), 0); }
}

const stream = { getTracks: () => [{ stop: () => undefined }] } as unknown as MediaStream;
const env = (over: Partial<RecEnv> = {}): RecEnv => ({
  secure: true, preferMp4: false, getUserMedia: async () => stream, MediaRecorder: FakeMR, ...over,
});

function setup(e = env()) {
  const b = memoryBackend();
  let clock = 1000;
  const r = new Recorder({
    env: e, putChunk: (c) => putChunk(b, c), finish: (m) => finishClip(b, m, clock), now: () => clock, newId: () => 'clip1', timeslice: 4000,
  });
  return { b, r, tick: (ms: number) => { clock += ms; } };
}

describe('recorder', () => {
  it('records, pauses, resumes and stops into one clip; chunks persist as they come', async () => {
    const { b, r, tick } = setup();
    expect(await r.start('nb1', 'Lecture')).toBeNull();
    expect(r.state).toBe('recording');
    const mr = FakeMR.last!;
    expect(mr.calls).toEqual(['new 64000', 'start 4000']);
    tick(4000); mr.emit([1, 2, 3]);
    await Promise.resolve(); await Promise.resolve();
    expect((await b.getAll<RecChunk>('recChunks')).map((c) => c.seq)).toEqual([0]);
    r.pause(); expect(r.state).toBe('paused');
    tick(10_000); // paused time does not count
    expect(r.clipTime()).toBe(4000);
    r.resume(); tick(2000);
    expect(r.clipTime()).toBe(6000);
    const clip = await r.stop();
    expect(r.state).toBe('idle');
    expect(clip).toMatchObject({ id: 'clip1', notebookId: 'nb1', name: 'Lecture', durationMs: 6000, mime: 'audio/webm;codecs=opus' });
    const asset = await b.get<{ kind: string; blob: Blob }>('assets', clip!.assetId);
    expect(asset!.kind).toBe('audio');
    expect([...new Uint8Array(await asset!.blob.arrayBuffer())]).toEqual([1, 2, 3, 7, 7]);
    expect(await b.getAll('recChunks')).toEqual([]);
    expect((await listClips(b, 'nb1')).map((c) => c.id)).toEqual(['clip1']);
  });

  it('flushNow asks for data; chunks left behind by a killed tab are recovered once quiet', async () => {
    const { b, r, tick } = setup();
    await r.start('nb1', 'x');
    tick(3000); r.flushNow(); tick(1000); FakeMR.last!.emit([4, 5]);
    await new Promise((res) => setTimeout(res, 0));
    expect(await b.getAll('recChunks')).toHaveLength(2);
    // The tab dies here: no stop(). Still being written (recent) → left alone.
    expect(await recoverClips(b, 'recovered', 1000 + 4000 + 5000)).toEqual([]);
    const got = await recoverClips(b, 'recovered', 1000 + 4000 + 30_000);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ id: 'clip1', name: 'recovered', notebookId: 'nb1', durationMs: 4000 });
    expect(await b.getAll('recChunks')).toEqual([]);
    expect(await recoverClips(b, 'recovered', 1e9)).toEqual([]);
  });

  it('an empty recording saves nothing', async () => {
    const b = memoryBackend();
    expect(await finishClip(b, { clipId: 'c', notebookId: 'n', name: 'a', startedAt: 0, durationMs: 0, mime: 'audio/webm' })).toBeNull();
    expect(await b.getAll('clips')).toEqual([]);
  });

  it('reports unavailable, insecure and denied without changing state', async () => {
    expect(await setup(env({ MediaRecorder: undefined })).r.start('n', 'a')).toBe('unsupported');
    expect(await setup(env({ getUserMedia: undefined, secure: false })).r.start('n', 'a')).toBe('insecure');
    expect(await setup(env({ getUserMedia: undefined, secure: true })).r.start('n', 'a')).toBe('unsupported');
    const denied = setup(env({ getUserMedia: async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); } }));
    expect(await denied.r.start('n', 'a')).toBe('denied');
    expect(denied.r.state).toBe('idle');
    const broken = setup(env({ getUserMedia: async () => { throw new Error('busy'); } }));
    expect(await broken.r.start('n', 'a')).toBe('failed');
    expect(unavailable(env())).toBeNull();
  });

  it('picks AAC/MP4 on Safari, Opus/WebM elsewhere, else lets the browser choose', () => {
    const all = () => true;
    expect(pickMime(all, true)).toBe('audio/mp4');
    expect(pickMime(all, false)).toBe('audio/webm;codecs=opus');
    expect(pickMime((m) => m === 'audio/webm', true)).toBe('audio/webm');
    expect(pickMime(() => false, false)).toBe('');
    expect(pickMime(() => { throw new Error('x'); }, false)).toBe('');
    expect(isSafariUa('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15')).toBe(true);
    expect(isSafariUa('Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36')).toBe(false);
    expect(isSafariUa('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/120 Mobile Safari/604.1')).toBe(false);
  });
});
