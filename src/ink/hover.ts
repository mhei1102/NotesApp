/** Pencil hover preview: a small outline of the nib (or eraser) under a hovering pen. */
import type { ToolSettings } from './ctx';

export function createHover(container: HTMLElement) {
  let el: HTMLDivElement | null = null;
  let d = 0;
  return {
    /** (x, y) in surface px; `scale`: view zoom. Tools without a nib show nothing. */
    show(x: number, y: number, t: ToolSettings, scale: number): void {
      const tool = t.tool;
      const size = tool === 'eraser' ? t.eraser.px * 2
        : tool === 'pen' || tool === 'pencil' || tool === 'highlighter' ? Math.max(3, t.size * scale) : 0;
      if (!size) { this.hide(); return; }
      if (!el) {
        el = document.createElement('div');
        el.className = 'hover-nib';
        el.setAttribute('aria-hidden', 'true');
        container.append(el);
      }
      if (size !== d) { d = size; el.style.width = el.style.height = `${size}px`; }
      el.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px)`;
      el.style.display = '';
    },
    hide(): void { if (el) el.style.display = 'none'; },
    remove(): void { el?.remove(); el = null; },
  };
}
