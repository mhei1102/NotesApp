/**
 * Default-settings pen output must stay exactly as it was before batch 10a (pen settings, pencil).
 * The fixture holds hashes of every canvas call made by the live and committed renderers for a set
 * of strokes, recorded from the code before the change. Equal call logs = identical pixels and the
 * same drawing work per pointer event. Regenerate only on purpose: BASELINE=1 npx vitest run penbaseline
 */
import { describe, expect, it } from 'vitest';
import { PEN_BASELINE } from './penbaseline.fixture';
import { LiveStroke } from './live';
import { drawStroke } from './pen';
import { logHash, recordingCtx } from './recordctx';
import type { Stroke } from './types';

// node:fs without @types/node.
const FS = 'node:fs';

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

/** A wavy handwriting-like path with varying pressure and spacing. */
function path(n: number, seed: number): number[] {
  const r = rng(seed);
  const out: number[] = [];
  let x = 40, y = 60;
  for (let i = 0; i < n; i++) {
    x += 0.4 + r() * 6;
    y += Math.sin(i / 3) * 3 + (r() - 0.5) * 2;
    out.push(x, y, Math.min(1, Math.max(0, 0.15 + 0.8 * r())));
  }
  return out;
}

type Kind = { tool: 'pen' | 'highlighter'; style?: Stroke['style'] };
const KINDS: Kind[] = [{ tool: 'pen' }, { tool: 'pen', style: 'fountain' }, { tool: 'pen', style: 'ball' }, { tool: 'pen', style: 'brush' }, { tool: 'highlighter' }];
const LENGTHS = [1, 2, 3, 7, 40, 160];
const SIZES = [1.4, 4];

function cases(): { name: string; stroke: Stroke }[] {
  const out: { name: string; stroke: Stroke }[] = [];
  let seed = 7;
  for (const k of KINDS) for (const n of LENGTHS) for (const size of SIZES) {
    const stroke: Stroke = { type: 'stroke', id: 'b', tool: k.tool, color: '#1d1d1f', size, pts: path(n, seed++), ...(k.style ? { style: k.style } : {}), ...(k.tool === 'highlighter' ? { alpha: 0.35 } : {}) };
    out.push({ name: `${k.tool}-${k.style ?? '-'}-${n}-${size}`, stroke });
  }
  return out;
}

function committed(s: Stroke, dark: boolean): string {
  const { ctx, log } = recordingCtx();
  drawStroke(ctx, s, dark);
  return logHash(log);
}

/** Feed the samples in uneven batches with predicted points, as the pointer handler does. */
function live(s: Stroke): string {
  const { ctx, log } = recordingCtx();
  ctx.setTransform(2, 0, 0, 2, 10, 20);
  const ls = new LiveStroke(ctx, { ...s, pts: [] });
  const p = s.pts;
  let i = 0, b = 1;
  while (i < p.length) {
    const take = Math.min(p.length - i, 3 * b);
    const batch = p.slice(i, i + take);
    i += take;
    b = (b % 3) + 1;
    const lx = batch[batch.length - 3], ly = batch[batch.length - 2];
    ls.extend(batch, i < p.length ? [lx + 2, ly + 1, lx + 4, ly + 2] : []);
  }
  ls.extend([], []);
  ls.redrawAll();
  return logHash(log);
}

function snapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of cases()) {
    out[`${c.name}:base`] = committed(c.stroke, false);
    out[`${c.name}:dark`] = committed(c.stroke, true);
    out[`${c.name}:live`] = live(c.stroke);
  }
  return out;
}

describe('pen baseline (default settings)', () => {
  it('live and committed rendering match the pre-batch-10a recording', async () => {
    const now = snapshot();
    if ((globalThis as { process?: { env: Record<string, string> } }).process?.env.BASELINE === '1') {
      const { writeFileSync }: { writeFileSync(p: URL, s: string): void } = await import(/* @vite-ignore */ FS);
      writeFileSync(new URL('./penbaseline.fixture.ts', import.meta.url),
        `/** Recorded by penbaseline.test.ts from the pen code before batch 10a. Do not edit. */\nexport const PEN_BASELINE: Record<string, string> = ${JSON.stringify(now, null, 1)};\n`);
      return;
    }
    const before = PEN_BASELINE;
    expect(Object.keys(now).length).toBe(KINDS.length * LENGTHS.length * SIZES.length * 3);
    expect(now).toEqual(before);
  });
});
