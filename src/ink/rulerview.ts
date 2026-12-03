/**
 * On-screen ruler (DOM): one finger or the mouse drags it, two fingers turn it, the angle in the
 * middle can be typed, the unit button switches cm / inch. A pen passes through to the page.
 * Position, angle and unit last for the session.
 */
import { edgeNear, lengthLabel, normAngle, RULER_W, shownAngle, snapAngle, ticks, turned, type Line, type RulerState, type RulerUnit } from './ruler';

const KEY = 'ruler';
function load(): RulerState | null {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return v && typeof v.cx === 'number' ? v : null; } catch { return null; }
}
function save(r: RulerState): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(r)); } catch { /* private mode: session only */ }
}

export interface RulerLabels { units: Record<RulerUnit, string>; angle: string; unit: string }

export function createRuler(container: HTMLElement, scale: () => number, labels: RulerLabels) {
  let st: RulerState | null = null;
  let el: HTMLDivElement | null = null;
  let canvas: HTMLCanvasElement, angleBtn: HTMLButtonElement, unitBtn: HTMLButtonElement;
  let len = 0, raf = 0, shown: number | null = null;
  const ptrs = new Map<number, [number, number]>();
  let raw = 0;

  const local = (e: PointerEvent): [number, number] => {
    const r = container.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  function place(): void {
    if (!el || !st) return;
    el.style.transform = `translate(${st.cx - len / 2}px, ${st.cy - RULER_W / 2}px) rotate(${st.angle}deg)`;
    angleBtn.textContent = `${shownAngle(st.angle)}°`;
    unitBtn.textContent = labels.units[st.unit];
  }
  function draw(): void {
    if (!el || !st) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(len * dpr);
    canvas.height = Math.round(RULER_W * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, len, RULER_W);
    ctx.strokeStyle = ctx.fillStyle = getComputedStyle(el).color;
    ctx.lineWidth = 1;
    ctx.font = '10px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'center';
    const mid = len / 2;
    ctx.beginPath();
    for (const t of ticks(st.unit, scale(), mid)) {
      const h = t.level === 2 ? 14 : t.level === 1 ? 10 : 6;
      for (const x of t.at === 0 ? [mid] : [mid - t.at, mid + t.at]) {
        const px = Math.round(x) + 0.5;
        ctx.moveTo(px, 0); ctx.lineTo(px, h);
        ctx.moveTo(px, RULER_W); ctx.lineTo(px, RULER_W - h);
        if (t.label) ctx.fillText(t.label, px, 26);
      }
    }
    ctx.stroke();
  }
  function commit(): void { if (st) { save(st); place(); } }

  function onDown(e: PointerEvent): void {
    if (e.pointerType === 'pen' || !st) return; // the pen writes along the edge
    e.stopPropagation();
    e.preventDefault();
    el!.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, local(e));
    raw = st.angle;
  }
  function onMove(e: PointerEvent): void {
    const p = ptrs.get(e.pointerId);
    if (!p || !st) return;
    e.stopPropagation();
    const q = local(e);
    const ids = [...ptrs.keys()];
    if (ids.length >= 2 && ids.slice(0, 2).includes(e.pointerId)) {
      const a = ptrs.get(ids[0])!, b = ptrs.get(ids[1])!;
      const before: [number, number, number, number] = [a[0], a[1], b[0], b[1]];
      ptrs.set(e.pointerId, q);
      const a1 = ptrs.get(ids[0])!, b1 = ptrs.get(ids[1])!;
      raw = turned(raw, before, [a1[0], a1[1], b1[0], b1[1]]);
      st.angle = snapAngle(raw);
      st.cx += (a1[0] + b1[0] - a[0] - b[0]) / 4;
      st.cy += (a1[1] + b1[1] - a[1] - b[1]) / 4;
    } else if (ids.length === 1) {
      st.cx += q[0] - p[0]; st.cy += q[1] - p[1];
      ptrs.set(e.pointerId, q);
    }
    place();
  }
  function onUp(e: PointerEvent): void {
    if (!ptrs.delete(e.pointerId)) return;
    e.stopPropagation();
    if (st) raw = st.angle;
    commit();
  }
  function editAngle(): void {
    if (!st) return;
    const input = document.createElement('input');
    input.type = 'number';
    input.inputMode = 'decimal';
    input.className = 'ruler-input';
    input.setAttribute('aria-label', labels.angle);
    input.value = String(shownAngle(st.angle));
    angleBtn.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      const v = parseFloat(input.value);
      if (ok && st && Number.isFinite(v)) st.angle = normAngle(v);
      input.replaceWith(angleBtn);
      commit();
    };
    input.addEventListener('keydown', (k) => { k.stopPropagation(); if (k.key === 'Enter') finish(true); if (k.key === 'Escape') finish(false); });
    input.addEventListener('blur', () => finish(true));
    input.addEventListener('pointerdown', (k) => k.stopPropagation());
  }
  function build(): void {
    el = document.createElement('div');
    el.className = 'ruler';
    canvas = document.createElement('canvas');
    canvas.className = 'ruler-ticks';
    angleBtn = document.createElement('button');
    angleBtn.type = 'button';
    angleBtn.className = 'ruler-angle';
    angleBtn.setAttribute('aria-label', labels.angle);
    unitBtn = document.createElement('button');
    unitBtn.type = 'button';
    unitBtn.className = 'ruler-unit';
    unitBtn.setAttribute('aria-label', labels.unit);
    for (const b of [angleBtn, unitBtn]) b.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'pen') e.stopPropagation(); });
    angleBtn.addEventListener('click', editAngle);
    unitBtn.addEventListener('click', () => { if (!st) return; st.unit = st.unit === 'cm' ? 'in' : 'cm'; commit(); draw(); });
    el.append(canvas, angleBtn, unitBtn);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    container.append(el);
  }

  return {
    get visible() { return !!el; },
    show(on: boolean): void {
      if (!on) { el?.remove(); el = null; ptrs.clear(); return; }
      if (el) return;
      const w = container.clientWidth, h = container.clientHeight;
      st = st ?? load() ?? { cx: w / 2, cy: h * 0.45, angle: 0, unit: 'cm' };
      st.cx = Math.min(Math.max(st.cx, 0), w); st.cy = Math.min(Math.max(st.cy, 0), h);
      len = Math.ceil(Math.hypot(w, h) * 2);
      build();
      el!.style.width = `${len}px`;
      place();
      draw();
    },
    /** Edge a stroke starting at (x, y) follows, or null (also when hidden). */
    line(x: number, y: number): Line | null { return el && st ? edgeNear(st, x, y, len / 2) : null; },
    /** Zoom changed: ticks follow it. */
    rescale(): void { if (el) draw(); },
    /** Measured length in screen px while drawing (null: show the angle again). Formatted once per frame. */
    readout(px: number | null): void {
      shown = px;
      if (raf || !el) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!el || !st) return;
        angleBtn.textContent = shown === null ? `${shownAngle(st.angle)}°` : `${lengthLabel(shown, scale(), st.unit)} ${labels.units[st.unit]}`;
      });
    },
    unit: (): RulerUnit => st?.unit ?? 'cm',
    remove(): void { cancelAnimationFrame(raf); el?.remove(); el = null; },
  };
}
