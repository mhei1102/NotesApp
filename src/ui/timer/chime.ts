/** Soft two-note chime made with WebAudio (no audio files). The context is unlocked on a tap. */
let ac: AudioContext | null = null;

function ctx(): AudioContext | null {
  try {
    if (!ac && typeof AudioContext !== 'undefined') ac = new AudioContext();
    return ac;
  } catch { return null; }
}

/** Call from a click (Safari only lets audio start after a user gesture). */
export function unlockChime(): void { void ctx()?.resume().catch(() => undefined); }

export function chime(): void {
  const a = ctx();
  if (!a) return;
  void a.resume().catch(() => undefined);
  const t0 = a.currentTime + 0.02;
  [[784, 0], [1047, 0.22]].forEach(([f, d]) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + d + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 1.2);
    o.connect(g).connect(a.destination);
    o.start(t0 + d);
    o.stop(t0 + d + 1.25);
  });
}
