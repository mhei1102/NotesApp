/**
 * View modes of the engine: the four scroll modes (continuous / paged, vertical / horizontal),
 * the whiteboard view and presentation. Everything here runs on view changes, pans and keys,
 * never inside a pen stroke.
 */
import { contentBounds } from './itemindex';
import { computeLayout, type PageRect } from './layout';
import {
  dirOf, fitPage, isPaged, keyAction, minScaleFor, overscroll, pageBounds, startOf, turnStep, type PageKey, type ScrollMode,
} from './paging';
import type { Scene } from './scene';
import { MAX_SCALE, MIN_SCALE } from './types';
import type { ViewApi } from './viewapi';
import { centreOn, clampView, DEFAULT_INSETS, NO_INSETS, panBy, viewRect, type View } from './view';

export interface BoardInfo {
  /** Page size, content bounds (null when empty) and the visible part, in page units; zoom. */
  w: number; h: number; content: { x0: number; y0: number; x1: number; y1: number } | null;
  view: { x0: number; y0: number; x1: number; y1: number }; scale: number;
}

export interface ModesApi {
  setScrollMode(m: ScrollMode): void;
  scrollMode(): ScrollMode;
  /** Paged: turn by `step` pages (animated). Continuous: scroll to that page. */
  turnPage(step: number): void;
  /** A navigation key (arrows, page up / down, space) in the current mode. */
  pageKey(k: PageKey): void;
  /** Presentation: current page fitted to the whole screen, black around it; off restores the view. */
  present(on: boolean): void;
  /** Whiteboard: zoom to fit the content / back to the centre / view and content for the mini-map. */
  fitContent(): void;
  boardCentre(): void;
  boardInfo(): BoardInfo | null;
  /** Whiteboard: centre the view on page point (x, y). */
  panTo(x: number, y: number): void;
  /** Presentation ink: pen strokes are shown but not stored, and cleared on page change. */
  setTempInk(on: boolean): void;
}

const TURN_MS = 220;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createModes(s: Scene, d: { setView(v: View): void; pageIndex(): number; initial(sv: View | null): View; render(): void }, start: ScrollMode) {
  let mode: ScrollMode = s.board ? 'vertical' : start;
  let cur = 0, anim = 0, presenting: { mode: ScrollMode; view: View } | null = null;
  let gstate: 'new' | 'pull' | 'inside' = 'new', pull = 0, wheelTimer = 0, coolUntil = 0;
  const paged = () => !s.board && isPaged(mode);
  const insets = () => (presenting ? NO_INSETS : DEFAULT_INSETS);
  const rect = (i: number): PageRect => s.layout.rects[Math.max(0, Math.min(i, s.layout.rects.length - 1))];
  const fit = (i: number) => fitPage(s.width, s.height, rect(i), insets());

  function layout() {
    return computeLayout(s.pages, s.board ? 'v' : dirOf(mode), !s.board && !presenting);
  }
  function relayout(): void { s.layout = layout(); cur = Math.min(cur, s.pages.length - 1); }

  function minScale(): number {
    if (s.board) return minScaleFor('board', s.width);
    if (paged() && s.width > 0) return minScaleFor('paged', s.width, fit(cur).scale);
    return MIN_SCALE;
  }

  function constrain(v: View): View {
    if (anim || s.width === 0) return v;
    const min = minScale();
    if (v.scale < min - 1e-9) v = paged() ? fit(cur) : { ...v, scale: min };
    if (v.scale > MAX_SCALE) v = { ...v, scale: MAX_SCALE };
    if (s.board) return clampView(v, s.layout.bounds, s.width, s.height, NO_INSETS);
    if (paged()) return clampView(v, pageBounds(s.layout, cur, !presenting), s.width, s.height, insets(), true);
    return clampView(v, s.layout.bounds, s.width, s.height, insets());
  }

  function turn(i: number, animate: boolean): void {
    i = Math.max(0, Math.min(i, s.pages.length - 1));
    if (presenting) s.only = i;
    cancelAnimationFrame(anim); anim = 0;
    if (s.temp && i !== cur) s.temp = new Map();
    cur = i;
    const to = constrain(fit(i));
    if (!animate || reduced()) { d.setView(to); return; }
    const from = { ...s.view }, t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / TURN_MS), e = 1 - (1 - k) ** 3;
      if (k >= 1) { anim = 0; d.setView(to); return; }
      anim = requestAnimationFrame(step);
      d.setView({ scale: from.scale + (to.scale - from.scale) * e, tx: from.tx + (to.tx - from.tx) * e, ty: from.ty + (to.ty - from.ty) * e });
    };
    anim = requestAnimationFrame(step);
  }

  function panEnd(): void {
    if (gstate === 'pull' && paged()) {
      const axis = dirOf(mode) === 'h' ? s.width : s.height;
      const st = turnStep(pull, axis, cur, s.pages.length);
      if (st) { coolUntil = performance.now() + 450; turn(cur + st, true); }
    }
    gstate = 'new'; pull = 0;
  }

  const hooks = {
    layout, constrain, minScale,
    presenting: () => !!presenting,
    /** A pan (finger / wheel). True when handled here (paged modes: clamp to the page, collect the pull). */
    pan(dx: number, dy: number, wheel: boolean): boolean {
      if (!paged()) return false;
      if (anim || (wheel && performance.now() < coolUntil)) {
        if (wheel) { window.clearTimeout(wheelTimer); wheelTimer = window.setTimeout(() => { gstate = 'new'; pull = 0; }, 160); }
        return true;
      }
      const want = panBy(s.view, dx, dy), got = constrain(want), os = overscroll(want, got, dirOf(mode));
      if (gstate === 'new') gstate = Math.abs(os) > 0.5 ? 'pull' : 'inside';
      if (gstate === 'pull') pull += os;
      d.setView(got);
      if (wheel) { window.clearTimeout(wheelTimer); wheelTimer = window.setTimeout(panEnd, 160); }
      return true;
    },
    panEnd,
    /** A pinch step: this gesture no longer turns pages. */
    zoomed(f: number) { if (Math.abs(f - 1) > 0.01) gstate = 'inside'; },
    /** Restored or first view. */
    initial(sv: View | null, savedPage: number | null): View {
      if (s.board) return sv ?? (() => { const r = rect(0); return centreOn({ scale: 1, tx: 0, ty: 0 }, s.width, s.height, r.x + r.w / 2, r.y + r.h / 2); })();
      cur = savedPage ?? 0;
      if (paged()) return sv ?? fit(cur);
      if (dirOf(mode) === 'h') return sv ?? startOf(fit(cur), rect(cur), 'h', insets());
      return d.initial(sv);
    },
    setPage(i: number) { cur = i; },
    dispose() { cancelAnimationFrame(anim); window.clearTimeout(wheelTimer); },
  };

  const api: ModesApi & Pick<ViewApi, 'scrollToPage' | 'scrollToRect'> = {
    scrollMode: () => mode,
    scrollToPage(i) {
      if (paged()) { turn(i, false); return; }
      d.setView(startOf(s.view, rect(i), dirOf(mode), insets()));
    },
    scrollToRect(i, b) {
      const r = s.layout.rects[i];
      if (!r) return;
      if (paged()) cur = i;
      d.setView(centreOn(s.view, s.width, s.height, r.x + b.x + b.w / 2, r.y + b.y + b.h / 2));
    },
    setScrollMode(m) {
      if (s.board || presenting || m === mode) return;
      const i = d.pageIndex(), scale = s.view.scale;
      mode = m; cur = i;
      relayout();
      if (paged()) turn(i, false);
      else d.setView(startOf({ ...fit(i), scale: Math.max(scale, MIN_SCALE) }, rect(i), dirOf(mode)));
    },
    turnPage(step) {
      if (paged()) { turn(cur + step, true); return; }
      const i = Math.max(0, Math.min(d.pageIndex() + step, s.pages.length - 1));
      d.setView(startOf(s.view, rect(i), dirOf(mode), insets()));
    },
    pageKey(k) {
      const r = rect(cur), ins = insets(), v = dirOf(mode) === 'v';
      const fits = v ? r.h * s.view.scale <= s.height - ins.top - ins.bottom + 1 : r.w * s.view.scale <= s.width - 2 * ins.side + 1;
      const a = keyAction(s.board ? 'vertical' : mode, k, s.width, s.height, fits);
      if ('turn' in a) { if (!anim) turn(cur + a.turn, true); return; }
      d.setView(panBy(s.view, -a.dx, -a.dy));
    },
    present(on) {
      if (s.board || on === !!presenting) return;
      if (on) {
        presenting = { mode, view: { ...s.view } };
        s.desk = '#000';
        cur = d.pageIndex();
        if (!isPaged(mode)) mode = dirOf(mode) === 'h' ? 'hpaged' : 'vpaged';
        relayout();
        turn(cur, false);
        return;
      }
      const back = presenting!;
      presenting = null; s.desk = null; s.only = null; mode = back.mode;
      relayout();
      d.setView(back.view);
    },
    fitContent() {
      if (!s.board) return;
      const r = rect(0), b = contentBounds(s.pages[0]?.items ?? []);
      if (!b) { api.boardCentre(); return; }
      const m = 40, box = { x: r.x + b.x0 - m, y: r.y + b.y0 - m, w: b.x1 - b.x0 + 2 * m, h: b.y1 - b.y0 + 2 * m };
      const v = fitPage(s.width, s.height, box, DEFAULT_INSETS), sc = Math.max(minScale(), Math.min(v.scale, 4));
      if (sc === v.scale) d.setView(v);
      else { d.setView({ ...s.view, scale: sc }); api.panTo((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2); }
    },
    boardCentre() {
      const r = rect(0);
      d.setView(centreOn({ scale: 1, tx: 0, ty: 0 }, s.width, s.height, r.x + r.w / 2, r.y + r.h / 2));
    },
    boardInfo() {
      if (!s.board) return null;
      const r = rect(0), vr = viewRect(s.view, s.width, s.height), p = s.pages[0];
      return {
        w: r.w, h: r.h, content: p ? contentBounds(p.items) : null, scale: s.view.scale,
        view: { x0: vr.x0 - r.x, y0: vr.y0 - r.y, x1: vr.x1 - r.x, y1: vr.y1 - r.y },
      };
    },
    setTempInk(on) { s.temp = on ? new Map() : null; d.render(); },
    panTo(x, y) { const r = rect(0); d.setView(centreOn(s.view, s.width, s.height, r.x + x, r.y + y)); },
  };
  return { hooks, api };
}
