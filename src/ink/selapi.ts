/** Selection commands of the engine API (action bar, paste bubble). */
import { clipboardItems } from './clipboard';
import type { Ctx, ToolSettings } from './ctx';
import { selectAll, selectionPng } from './selactions';
import { runAction, type SelectionAction } from './selkeys';
import type { TextEdit } from './textedit';

export function createSelApi(ctx: Ctx, d: {
  t: ToolSettings; text: TextEdit; busy(): boolean; pageIndex(): number; pasteExternal?(at: { x: number; y: number } | null): void;
}) {
  const sel = () => ctx.sel;
  return {
    selectionAction(a: SelectionAction) {
      if (d.busy()) return;
      if (a === 'selectAll') { d.text.commit(); d.t.tool = 'lasso'; selectAll(ctx, sel().active ? sel().pageIndex() : d.pageIndex()); }
      else runAction(sel(), a);
    },
    selectionImage: () => selectionPng(ctx),
    setKeepRatio(on: boolean) { sel().keepRatio = on; sel().emit(); },
    recolorSelection(c: string) { if (!d.busy()) sel().recolor(c); },
    paste() {
      if (d.busy()) return;
      const b = sel().bubble;
      if (!clipboardItems()) { sel().hideBubble(); d.pasteExternal?.(b && { x: b.x, y: b.y }); return; }
      if (b) sel().paste(b.pi, b.x, b.y); else sel().paste(d.pageIndex());
    },
    dismissBubble: () => sel().hideBubble(),
  };
}
