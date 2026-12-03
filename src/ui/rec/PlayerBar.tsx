/** Slim player bar: play / pause, ±10 s, scrubber with times, speed, note playback mode, follow, close. */
import type { PlayMode } from '../../ink';
import { fmtTime } from '../../timer/timer';
import { FollowIcon, PauseIcon, PlayIcon, SkipIcon } from '../b12Icons';
import { CloseIcon } from '../navIcons';
import { S } from '../strings';
import { SPEEDS, type usePlayer } from './usePlayer';

const MODES: PlayMode[] = ['off', 'dim', 'spotlight'];

export function PlayerBar({ p }: { p: ReturnType<typeof usePlayer> }) {
  const s = p.st;
  if (!s) return null;
  const total = Math.max(s.total, s.t);
  const nextRate = SPEEDS[(SPEEDS.indexOf(s.rate) + 1) % SPEEDS.length];
  return (
    <div className="player-bar" role="region" aria-label={s.clip.name}>
      <button type="button" className="btn" aria-label={S.back10} onClick={() => p.skip(-10_000)}><SkipIcon dir={-1} /></button>
      <button type="button" className="btn player-play" aria-label={s.playing ? S.pausePlay : S.play} onClick={p.toggle}>
        {s.playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button type="button" className="btn" aria-label={S.fwd10} onClick={() => p.skip(10_000)}><SkipIcon dir={1} /></button>
      <span className="player-time">{fmtTime(s.t, false)}</span>
      <input type="range" className="player-scrub" aria-label={S.seek} min={0} max={Math.max(1, Math.round(total))} step={100}
        value={Math.round(s.t)} onChange={(e) => p.seek(Number(e.target.value))} />
      <span className="player-time">{fmtTime(total, false)}</span>
      <button type="button" className="chip player-rate" aria-label={S.speed} onClick={() => p.setRate(nextRate)}>{s.rate}×</button>
      <div className="segmented player-modes" role="tablist">
        {MODES.map((m) => (
          <button key={m} type="button" role="tab" aria-selected={s.mode === m} onClick={() => p.setMode(m)}>{S.playModes[m]}</button>
        ))}
      </div>
      <button type="button" className="btn tool" aria-label={S.follow} aria-pressed={s.follow} onClick={() => p.setFollow(!s.follow)}><FollowIcon /></button>
      <button type="button" className="btn" aria-label={S.close} onClick={p.close}><CloseIcon /></button>
    </div>
  );
}
