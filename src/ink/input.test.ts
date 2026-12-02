import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { attachInput, type InputSink } from './input';

class El extends EventTarget {
  getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; }
  setPointerCapture() {}
  releasePointerCapture() {}
  hasPointerCapture() { return false; }
}

const ev = (type: string, pointerId: number, pointerType: string, x: number, y: number, pressure = 0.5) =>
  Object.assign(new Event(type), { pointerId, pointerType, clientX: x, clientY: y, pressure, button: 0 });

function sink(fingerDraw: boolean) {
  const log: string[] = [];
  const s: InputSink = {
    strokeStart: (x, y) => log.push(`start ${x},${y}`),
    strokeMove: (sm) => log.push(`move ${sm[0]},${sm[1]}`),
    strokeEnd: () => log.push('end'),
    pan: () => log.push('pan'), zoom: () => log.push('zoom'), undo() {}, redo() {},
    grab: () => false, context() {}, key: () => false,
    mode: { fingerDraw, readOnly: false },
  };
  return { s, log };
}

describe('attachInput', () => {
  const g = globalThis as Record<string, unknown>;
  let saved: unknown[];
  beforeEach(() => { saved = [g.document, g.window]; g.document = new EventTarget(); g.window = new EventTarget(); });
  afterEach(() => { [g.document, g.window] = saved; });

  it('a resting finger in finger-drawing mode never takes over a pen stroke', () => {
    const el = new El();
    const { s, log } = sink(true);
    attachInput(el as unknown as HTMLElement, s);
    el.dispatchEvent(ev('pointerdown', 1, 'touch', 10, 10)); // palm lands first
    el.dispatchEvent(ev('pointerdown', 2, 'pen', 100, 100, 0.7));
    el.dispatchEvent(ev('pointermove', 1, 'touch', 60, 60)); // palm slides
    el.dispatchEvent(ev('pointermove', 2, 'pen', 120, 120, 0.7));
    el.dispatchEvent(ev('pointerup', 2, 'pen', 120, 120));
    expect(log).toEqual(['start 100,100', 'move 120,120', 'end']);
  });

  it('touches during a pen stroke neither pan nor end it', () => {
    const el = new El();
    const { s, log } = sink(false);
    attachInput(el as unknown as HTMLElement, s);
    el.dispatchEvent(ev('pointerdown', 2, 'pen', 100, 100, 0.7));
    el.dispatchEvent(ev('pointerdown', 1, 'touch', 10, 10));
    el.dispatchEvent(ev('pointermove', 1, 'touch', 50, 50));
    el.dispatchEvent(ev('pointerup', 1, 'touch', 50, 50));
    el.dispatchEvent(ev('pointermove', 2, 'pen', 110, 110, 0.7));
    el.dispatchEvent(ev('pointerup', 2, 'pen', 110, 110));
    expect(log).toEqual(['start 100,100', 'move 110,110', 'end']);
  });
});
