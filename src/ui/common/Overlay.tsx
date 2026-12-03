import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { S } from '../strings';
import { paneBox } from '../split/pane';

function useEscape(onClose: () => void) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
}

/** Centred card on a dimmed backdrop (bottom sheet on phones). */
export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  useEscape(onClose);
  return (
    <div className="backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>{children}</div>
    </div>
  );
}

/** Small menu anchored under (or above) a rect, kept inside the viewport. */
export function Popover({ anchor, onClose, children, label }: {
  anchor: DOMRect; onClose: () => void; children: ReactNode; label: string;
}) {
  useEscape(onClose);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    // Inside a split pane, fixed elements are placed relative to the pane.
    const b = paneBox(el), vw = b.width, vh = b.height;
    const a = { left: anchor.left - b.left, top: anchor.top - b.top, bottom: anchor.bottom - b.top };
    let top = a.bottom + 6;
    if (top + h > vh - 8) top = Math.max(8, a.top - h - 6);
    const left = Math.min(vw - w - 8, Math.max(8, a.left + anchor.width / 2 - w / 2));
    setPos({ left, top });
  }, [anchor]);
  return (
    <div className="backdrop clear" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className="popover" role="menu" aria-label={label}
        style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden' }}>
        {children}
      </div>
    </div>
  );
}

export function MenuItem({ icon, label, onClick, danger, disabled }: {
  icon?: ReactNode; label: string; onClick: () => void; danger?: boolean; disabled?: boolean;
}) {
  return (
    <button type="button" role="menuitem" className={danger ? 'menu-item danger' : 'menu-item'}
      disabled={disabled} onClick={onClick}>
      {icon}<span>{label}</span>
    </button>
  );
}

/** Confirmation for irreversible actions. */
export function Confirm({ text, action, onConfirm, onClose }: {
  text: string; action: string; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Sheet onClose={onClose} label={text}>
      <p className="confirm-text">{text}</p>
      <div className="sheet-actions">
        <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
        <button type="button" className="pill danger" onClick={() => { onConfirm(); onClose(); }}>{action}</button>
      </div>
    </Sheet>
  );
}
