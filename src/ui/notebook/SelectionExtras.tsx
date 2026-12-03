/** Selection bar extras: the arrange popover (align, distribute, flip) and the screenshot hand-off. */
import type { AlignMode, Engine, SelectionAction } from '../../ink';
import { Popover } from '../common/Overlay';
import { AlignModeIcon, DistributeIcon, FlipIcon } from '../editIcons';
import { deliver } from '../share';
import { S } from '../strings';

const ALIGNS: AlignMode[] = ['left', 'center', 'right', 'top', 'middle', 'bottom'];

export function ArrangePopover({ anchor, count, onClose, onAction }: {
  anchor: DOMRect; count: number; onClose(): void; onAction(a: SelectionAction): void;
}) {
  const b = (a: SelectionAction, label: string, icon: React.ReactNode, ok = true) => (
    <button key={a} type="button" className="btn" aria-label={label} disabled={!ok} onClick={() => onAction(a)}>{icon}</button>
  );
  return (
    <Popover anchor={anchor} onClose={onClose} label={S.arrange}>
      <div className="editor-col">
        <div className="group">{ALIGNS.map((m) => b(`align-${m}`, S.align[m], <AlignModeIcon mode={m} />, count > 1))}</div>
        <div className="group">
          {b('distributeH', S.distributeH, <DistributeIcon axis="h" />, count > 2)}
          {b('distributeV', S.distributeV, <DistributeIcon axis="v" />, count > 2)}
          <span className="divider" />
          {b('flipH', S.flipH, <FlipIcon axis="h" />)}
          {b('flipV', S.flipV, <FlipIcon axis="v" />)}
        </div>
      </div>
    </Popover>
  );
}

/**
 * Transparent PNG of the selection: copied to the clipboard when the browser can, and handed to
 * the share sheet / download as well.
 */
export async function shareScreenshot(engine: Engine, notice: (s: string) => void, onTap: (f: File) => void): Promise<void> {
  // Safari wants clipboard.write called inside the tap: pass it a promise of the blob.
  const blob = engine.selectionImage();
  let copied: Promise<boolean> = Promise.resolve(false);
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    const png = blob.then((b) => b ?? Promise.reject(new Error('empty')));
    copied = navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(() => true, () => false);
  }
  const b = await blob;
  if (!b) return;
  // Do not wait on the clipboard first: a pending permission prompt would hold up the file.
  void copied.then((ok) => { if (ok) notice(S.screenshotCopied); });
  const file = new File([b], `${S.screenshot}.png`, { type: 'image/png' });
  // Safari lost the tap while the image was made: a small button shares it on the next tap.
  if ((await deliver(file)) === 'tap') onTap(file);
}
