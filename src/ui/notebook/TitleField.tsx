import { useState } from 'react';
import { S } from '../strings';

/** Notebook title; tap to edit inline. */
export function TitleField({ value, onChange }: { value: string; onChange(v: string): void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (!editing) {
    return (
      <button type="button" className="nb-title" aria-label={`${S.rename}: ${value}`}
        onClick={() => { setDraft(value); setEditing(true); }}>{value}</button>
    );
  }
  const commit = () => { setEditing(false); const v = draft.trim(); if (v && v !== value) onChange(v); };
  return (
    <form className="nb-title-form" onSubmit={(e) => { e.preventDefault(); commit(); }}>
      <input className="nb-title-input" autoFocus value={draft} aria-label={S.title}
        onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false); }} />
    </form>
  );
}
