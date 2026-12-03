import { useEffect, useRef, useState } from 'react';
import { needsBackup, type Repo } from '../../store';
import { Sheet } from '../common/Overlay';
import { BackupIcon, DiskIcon, HandIcon, InfoIcon, LockIcon, RestoreFileIcon } from '../navIcons';
import { unlockedCount } from '../lockSession';
import { KeyboardIcon } from '../b10Icons';
import { PrefsSection, ShortcutList } from '../PrefsSheet';
import { S } from '../strings';
import { ClipsIcon } from '../b12Icons';

declare const __APP_VERSION__: string;
declare const __BUILD_DATE__: string;
const version = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const built = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : '';

/** Settings button dot: edits and no backup for 7+ days. */
export function useBackupDot(repo: Repo, edits: number[], rev: number): boolean {
  const [last, setLast] = useState<number | undefined | null>(null);
  useEffect(() => { void repo.meta<number>('lastBackup').then((t) => setLast(t)); }, [repo, rev]);
  return last !== null && needsBackup(last, edits);
}

function useStorage(): { used: number; quota: number } | null {
  const [v, setV] = useState<{ used: number; quota: number } | null>(null);
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setV({ used: e.usage ?? 0, quota: e.quota ?? 0 }), () => undefined);
  }, []);
  return v;
}

export function SettingsSheet({ repo, onClose, onBackup, onRestore, onLockNow, onRecordings }: {
  repo: Repo; onClose(): void; onBackup(): void; onRestore(f: File): void; onLockNow(): void; onRecordings(): void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const storage = useStorage();
  const [finger, setFinger] = useState(false);
  const [keys, setKeys] = useState(false);
  useEffect(() => { void repo.meta<boolean>('fingerDraw').then((v) => setFinger(!!v)); }, [repo]);
  const toggleFinger = () => { setFinger(!finger); void repo.setMeta('fingerDraw', !finger); };
  const mb = storage ? (storage.used / 1048576).toFixed(storage.used < 10485760 ? 1 : 0) : '';
  return (
    <Sheet onClose={onClose} label={S.settings}>
      <div className="settings">
        <button type="button" className="menu-item" onClick={() => { onClose(); onBackup(); }}><BackupIcon /><span>{S.backupAll}</span></button>
        <button type="button" className="menu-item" onClick={() => input.current?.click()}><RestoreFileIcon /><span>{S.restoreBackup}</span></button>
        {unlockedCount() > 0 && <button type="button" className="menu-item" onClick={() => { onClose(); onLockNow(); }}><LockIcon locked /><span>{S.lockNow}</span></button>}
        <div className="set-row">
          <DiskIcon /><span>{S.storage}</span>
          {storage && <span className="set-storage">
            <span className="set-bar"><span style={{ width: `${Math.min(100, (storage.used / Math.max(1, storage.quota)) * 100)}%` }} /></span>
            <span className="set-value">{S.megabytes(mb)}</span>
          </span>}
        </div>
        <button type="button" className="menu-item" onClick={onRecordings}><ClipsIcon /><span>{S.allRecordings}</span></button>
        <label className="set-row">
          <HandIcon /><span>{S.fingerDraw}</span>
          <input type="checkbox" role="switch" className="switch" checked={finger} onChange={toggleFinger} />
        </label>
        <PrefsSection />
        <button type="button" className="menu-item" aria-expanded={keys} onClick={() => setKeys(!keys)}><KeyboardIcon /><span>{S.shortcuts}</span></button>
        {keys && <ShortcutList />}
        <div className="set-row"><InfoIcon /><span>{S.version}</span><span className="set-value">{version}{built && ` · ${built}`}</span></div>
      </div>
      <input ref={input} type="file" hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { onClose(); onRestore(f); } }} />
    </Sheet>
  );
}
