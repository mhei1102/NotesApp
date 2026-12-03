import { useEffect, useRef, useState } from 'react';
import type { Notebook, NotebookLock } from '../model/types';
import { checkLock, HINT_AFTER, makeLock } from '../store/lock';
import { Sheet } from './common/Overlay';
import { BackIcon } from './icons';
import { LockIcon } from './navIcons';
import { S } from './strings';

/** Password input that shakes (or just flashes red with reduced motion) after a wrong try. */
function PasswordInput({ label, value, onChange, bad, autoFocus }: {
  label: string; value: string; onChange(v: string): void; bad: number; autoFocus?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !bad) return;
    el.classList.remove('shake');
    void el.offsetWidth; // restart the animation
    el.classList.add('shake');
    el.select();
  }, [bad]);
  return (
    <input ref={ref} className={bad ? 'text-field pw-field bad' : 'text-field pw-field'} type="password" value={value}
      autoComplete="off" autoFocus={autoFocus} placeholder={label} aria-label={label} aria-invalid={bad > 0}
      onChange={(e) => onChange(e.target.value)} onAnimationEnd={(e) => e.currentTarget.classList.remove('shake')} />
  );
}

/** Wrong-try counter + hint for a lock. */
function useTries(lock: NotebookLock | undefined) {
  const [bad, setBad] = useState(0);
  const hint = bad >= HINT_AFTER && lock?.hint ? <p className="sheet-note">{S.hintIs(lock.hint)}</p> : null;
  return { bad, fail: () => setBad((b) => b + 1), hint };
}

/** Set (no lock yet), change or remove a notebook's password. `onDone(null)` removes it. */
export function PasswordSheet({ nb, mode, onClose, onDone }: {
  nb: Notebook; mode: 'set' | 'change' | 'remove'; onClose(): void; onDone(lock: NotebookLock | null): void;
}) {
  const [old, setOld] = useState('');
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [hint, setHint] = useState(nb.lock?.hint ?? '');
  const [busy, setBusy] = useState(false);
  const [mismatch, setMismatch] = useState(0);
  const tries = useTries(nb.lock);
  const needOld = mode !== 'set';
  const needNew = mode !== 'remove';

  const submit = async () => {
    if (busy) return;
    if (needNew && (!pw || pw !== again)) { setMismatch((m) => m + 1); return; }
    setBusy(true);
    try {
      if (needOld && !(nb.lock && await checkLock(nb.lock, old))) { tries.fail(); return; }
      onDone(needNew ? await makeLock(pw, hint) : null);
      onClose();
    } finally { setBusy(false); }
  };
  const label = mode === 'set' ? S.setPassword : mode === 'change' ? S.changePassword : S.removePassword;
  return (
    <Sheet onClose={onClose} label={label}>
      <form className="pw-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {needOld && <PasswordInput label={S.oldPassword} value={old} onChange={setOld} bad={tries.bad} autoFocus />}
        {tries.hint}
        {needNew && <>
          <PasswordInput label={mode === 'set' ? S.password : S.newPassword} value={pw} onChange={setPw} bad={0} autoFocus={!needOld} />
          <PasswordInput label={S.confirmPassword} value={again} onChange={setAgain} bad={mismatch} />
          {mismatch > 0 && pw !== again && <p className="sheet-note bad-note">{S.mismatch}</p>}
          <input className="text-field" value={hint} onChange={(e) => setHint(e.target.value)} placeholder={S.passwordHint} aria-label={S.passwordHint} />
          {mode === 'set' && <p className="sheet-note">{S.lockNote}</p>}
        </>}
        <div className="sheet-actions">
          <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
          <button type="submit" className={mode === 'remove' ? 'pill danger' : 'pill primary'} disabled={busy}>
            {busy ? `${S.checking}…` : mode === 'remove' ? S.removePassword : S.done}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** Full-screen gate before a locked notebook opens. */
export function UnlockScreen({ nb, onUnlock, onBack }: { nb: Notebook; onUnlock(): void; onBack(): void }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const tries = useTries(nb.lock);
  const submit = async () => {
    if (busy || !nb.lock) return;
    setBusy(true);
    const ok = await checkLock(nb.lock, pw).catch(() => false);
    setBusy(false);
    if (ok) onUnlock(); else { tries.fail(); }
  };
  return (
    <div className="unlock-screen">
      <button type="button" className="btn unlock-back" aria-label={S.back} onClick={onBack}><BackIcon /></button>
      <form className="unlock-card" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <span className="unlock-badge"><LockIcon locked /></span>
        <h1 className="unlock-title">{nb.title}</h1>
        <PasswordInput label={S.password} value={pw} onChange={setPw} bad={tries.bad} autoFocus />
        {tries.bad > 0 && <p className="sheet-note bad-note" role="alert">{S.wrongPassword}</p>}
        {tries.hint}
        <button type="submit" className="pill primary" disabled={busy || !pw}>{busy ? `${S.checking}…` : S.open}</button>
      </form>
    </div>
  );
}
