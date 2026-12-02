/** The engine's two stacked full-size canvases. */
export function makeCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
  return c;
}
export function context(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d', { desynchronized: true });
  if (!ctx) throw new Error('Canvas 2D not available');
  return ctx;
}
