/**
 * The original five shapes must render exactly as before batch 10a (new shape options are stored
 * only when not the default). Hashes of shapeOps, the canvas call log and the PDF paths, recorded
 * from the code before the change. Regenerate only on purpose: BASELINE=1 npx vitest run shapebaseline
 */
import { describe, expect, it } from 'vitest';
import { shapeToPdf } from '../pdf/geometry';
import { logHash, recordingCtx } from './recordctx';
import { SHAPE_BASELINE } from './shapebaseline.fixture';
import { drawShape, shapeBox, shapeHit, shapeOps } from './shapes';
import type { ShapeItem, ShapeKind } from './types';

const FS = 'node:fs';
const KINDS: ShapeKind[] = ['line', 'arrow', 'rect', 'ellipse', 'triangle'];

function snapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const shape of KINDS) for (const [w, h] of [[120, 80], [-60, 40], [30, -90]]) for (const rotation of [0, 0.7]) for (const fill of [null, '#d93025']) {
    const sh: ShapeItem = { type: 'shape', id: 's', shape, x: 50, y: 70, w, h, rotation, color: '#1d1d1f', size: 2.4, fill };
    const { ctx, log } = recordingCtx();
    drawShape(ctx, sh, false);
    drawShape(ctx, sh, true);
    const b = shapeBox(sh);
    log.push(JSON.stringify(shapeOps(sh)), JSON.stringify(shapeToPdf(sh, [1, 0, 0, -1, 0, 842], false)), JSON.stringify(b),
      String(shapeHit(sh, 50, 70, 60, 80, 3)), String(shapeHit(sh, 80, 100, 80, 100, 1)));
    out[`${shape}:${w}:${h}:${rotation}:${fill}`] = logHash(log);
  }
  return out;
}

describe('shape baseline (original kinds)', () => {
  it('ops, canvas calls and PDF paths match the pre-batch-10a recording', async () => {
    const now = snapshot();
    if ((globalThis as { process?: { env: Record<string, string> } }).process?.env.BASELINE === '1') {
      const { writeFileSync }: { writeFileSync(p: URL, s: string): void } = await import(/* @vite-ignore */ FS);
      writeFileSync(new URL('./shapebaseline.fixture.ts', import.meta.url),
        `/** Recorded by shapebaseline.test.ts from the shape code before batch 10a. Do not edit. */\nexport const SHAPE_BASELINE: Record<string, string> = ${JSON.stringify(now, null, 1)};\n`);
      return;
    }
    expect(now).toEqual(SHAPE_BASELINE);
  });
});
