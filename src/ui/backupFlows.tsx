import { useCallback, useState } from 'react';
import { backupFileName, backupLibrary, BackupError, restoreLibrary, type RestoreSummary, type Store } from '../store';
import { Sheet } from './common/Overlay';
import { deliver, safeFileName, shareFile } from './share';
import { S } from './strings';

type State = { busy: string } | { error: string } | { summary: RestoreSummary } | { share: File } | null;

function FlowSheet({ state, onClose }: { state: NonNullable<State>; onClose(): void }) {
  const ok = <div className="sheet-actions"><button type="button" className="pill primary" onClick={onClose}>{S.ok}</button></div>;
  if ('busy' in state) return <Sheet onClose={() => undefined} label={state.busy}><p className="sheet-note">{state.busy}…</p></Sheet>;
  if ('error' in state) return <Sheet onClose={onClose} label={S.settings}><p className="confirm-text">{state.error}</p>{ok}</Sheet>;
  if ('share' in state) {
    return (
      <Sheet onClose={onClose} label={S.share}>
        <div className="sheet-actions">
          <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
          <button type="button" className="pill primary" onClick={() => { void shareFile(state.share); onClose(); }}>{S.share}</button>
        </div>
      </Sheet>
    );
  }
  const s = state.summary;
  return (
    <Sheet onClose={onClose} label={S.restoreBackup}>
      <dl className="gn-summary">
        <div><dt>{S.restoreAdded}</dt><dd>{s.added}</dd></div>
        <div><dt>{S.restoreUpdated}</dt><dd>{s.updated}</dd></div>
        <div><dt>{S.restoreUnchanged}</dt><dd>{s.unchanged}</dd></div>
      </dl>
      {s.orphans > 0 && <p className="sheet-note">{S.restoreOrphans(s.orphans)}</p>}
      {ok}
    </Sheet>
  );
}

/** Backup (all / one notebook) and restore, with progress, share fallback and summary sheets. */
export function useBackup(store: Store, onRestored: () => void) {
  const [state, setState] = useState<State>(null);

  const backup = useCallback(async (nb?: { id: string; title: string }) => {
    setState({ busy: S.backingUp });
    try {
      const blob = await backupLibrary(store, nb?.id);
      const name = nb ? safeFileName(nb.title, 'notesbackup') : backupFileName();
      const file = new File([blob], name, { type: 'application/zip' });
      if (!nb) await store.repo.setMeta('lastBackup', Date.now());
      setState((await deliver(file)) === 'tap' ? { share: file } : null);
    } catch {
      setState({ error: S.backupFailed });
    }
  }, [store]);

  const restore = useCallback(async (file: File) => {
    setState({ busy: S.restoring });
    try {
      const summary = await restoreLibrary(store, file);
      setState({ summary });
      onRestored();
    } catch (e) {
      setState({ error: e instanceof BackupError ? S.restoreInvalid : S.restoreFailed });
    }
  }, [store, onRestored]);

  return { backup, restore, sheet: state && <FlowSheet state={state} onClose={() => setState(null)} /> };
}
