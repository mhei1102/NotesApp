/** App preferences (appearance, toolbar, hand, gestures) and the shortcuts list, from one table. */
import { SCROLL_MODES, type GestureSettings, type ScrollMode } from '../ink';
import { ScrollModeIcon } from './b12bIcons';
import type { ReactNode } from 'react';
import { setAppPrefs, useAppPrefs } from './appPrefs';
import { FullIcon } from './b10Icons';
import { Sheet } from './common/Overlay';
import { capsFor, SHORTCUTS } from './shortcuts';
import { S } from './strings';
import type { Appearance } from './theme';

function Seg<T extends string>({ value, list, names, on, label }: { value: T; list: readonly T[]; names: Record<T, string>; on(v: T): void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {list.map((v) => <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => on(v)}>{names[v]}</button>)}
    </div>
  );
}

function Switch({ label, on, set }: { label: string; on: boolean; set(v: boolean): void }) {
  return (
    <label className="set-row">
      <span>{label}</span>
      <input type="checkbox" role="switch" className="switch" checked={on} onChange={() => set(!on)} />
    </label>
  );
}

/** The four scroll modes as icon buttons. */
export function ScrollSeg({ value, on }: { value: ScrollMode; on(v: ScrollMode): void }) {
  return (
    <div className="segmented icons" role="radiogroup" aria-label={S.scrollMode}>
      {SCROLL_MODES.map((m) => (
        <button key={m} type="button" role="radio" aria-checked={value === m} aria-label={S.scrollModes[m]} title={S.scrollModes[m]} onClick={() => on(m)}>
          <ScrollModeIcon mode={m} />
        </button>
      ))}
    </div>
  );
}

const GESTURES: (keyof GestureSettings)[] = ['scribble', 'circleLasso', 'fingerTaps', 'doubleTap', 'hover'];

/** The preference rows (also inside the library settings sheet). */
export function PrefsSection() {
  const p = useAppPrefs();
  return (
    <div className="prefs">
      <div className="pref-row"><span>{S.appearance}</span>
        <Seg label={S.appearance} value={p.appearance} list={['light', 'dark', 'system'] as Appearance[]} names={S.themes} on={(appearance) => setAppPrefs({ appearance })} />
      </div>
      <div className="pref-row"><span>{S.toolbarPos}</span>
        <Seg label={S.toolbarPos} value={p.dock} list={['top', 'bottom'] as const} names={S.dockPos} on={(dock) => setAppPrefs({ dock })} />
      </div>
      <div className="pref-row"><span>{S.scrollMode}</span>
        <ScrollSeg value={p.scroll} on={(scroll) => setAppPrefs({ scroll })} />
      </div>
      <Switch label={S.leftHanded} on={p.leftHanded} set={(leftHanded) => setAppPrefs({ leftHanded })} />
      <div className="pref-head">{S.gestures}</div>
      {GESTURES.map((k) => (
        <Switch key={k} label={S[k]} on={p.gestures[k]} set={(v) => setAppPrefs({ gestures: { ...p.gestures, [k]: v } })} />
      ))}
    </div>
  );
}

const apple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Shortcut rows; entries sharing a label are shown on one row. */
export function ShortcutList() {
  const rows: { label: string; caps: string[] }[] = [];
  for (const sc of SHORTCUTS) {
    const caps = capsFor(sc, apple);
    const row = rows.find((r) => r.label === sc.label);
    if (row) row.caps.push(caps); else rows.push({ label: sc.label, caps: [caps] });
  }
  return (
    <dl className="shortcut-list">
      {rows.map((r) => (
        <div key={r.label} className="shortcut-row">
          <dt>{r.label}</dt>
          <dd>{r.caps.map((c) => <kbd key={c}>{c}</kbd>)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PrefsSheet({ onClose, full, extra }: { onClose(): void; full?: { on: boolean; toggle(): void }; extra?: ReactNode }) {
  return (
    <Sheet onClose={onClose} label={S.settings}>
      <div className="settings prefs-sheet">
        {extra}
        {full && <button type="button" className="menu-item" onClick={() => { onClose(); full.toggle(); }}>
          <FullIcon exit={full.on} /><span>{full.on ? S.exitFullscreen : S.fullscreen}</span></button>}
        <PrefsSection />
        <div className="pref-head">{S.shortcuts}</div>
        <ShortcutList />
      </div>
    </Sheet>
  );
}
