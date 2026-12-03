import type { PageRect } from './layout';
import type { View } from './view';

/** The slim "add page" button under the last page. A DOM element so taps work for every input type. */
export function createStrip(container: HTMLElement, label: string, onAdd: () => void) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'add-strip';
  el.setAttribute('aria-label', label);
  el.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  // Keep the engine's pointer handling (strokes, pan) away from the button.
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.addEventListener('click', onAdd);
  container.append(el);
  return {
    /** Position over world rect `r` (null hides it). */
    place(r: PageRect | null, v: View) {
      el.hidden = !r;
      if (!r) return;
      const x = r.x * v.scale + v.tx;
      const y = r.y * v.scale + v.ty;
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.width = `${Math.max(32, r.w * v.scale)}px`;
      el.style.height = `${Math.max(32, r.h * v.scale)}px`;
    },
    remove: () => el.remove(),
  };
}
