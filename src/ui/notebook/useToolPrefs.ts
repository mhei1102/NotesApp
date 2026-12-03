import { useEffect, useRef, useState } from 'react';
import type { Repo } from '../../store';
import {
  normalizePrefs, PREFS_KEY, selectColor, selectSize, setColorSlot, setSizeSlot, type PresetTool, type SizeTool, type ToolPrefs,
} from '../presets';
import type { EditorState } from './ToolEditors';

/** Last prefs seen this session (opening another notebook starts from them without a flash). */
let cached: ToolPrefs | null = null;

export async function loadPrefs(repo: Repo): Promise<ToolPrefs> {
  if (cached) return cached;
  cached = normalizePrefs(await repo.meta(PREFS_KEY).catch(() => undefined));
  // Batch 12a: the record button joins the end of the row once (it can be unpinned later).
  if (!(await repo.meta('recPinned').catch(() => true))) {
    if (!cached.pins.includes('record')) cached = { ...cached, pins: [...cached.pins, 'record'] };
    const done = cached;
    void repo.setMeta(PREFS_KEY, done).then(() => repo.setMeta('recPinned', true)).catch(() => undefined);
  }
  return cached;
}

/**
 * Tool preferences state, saved to `meta` shortly after each change, plus the slot-tap rule:
 * tapping a slot selects it; tapping the selected one opens its editor.
 */
export function useToolPrefs(repo: Repo, initial: ToolPrefs, text: { color: string; setColor(c: string): void }) {
  const [prefs, setPrefs] = useState(initial);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const first = useRef(true);
  useEffect(() => {
    cached = prefs;
    if (first.current) { first.current = false; return; }
    const t = window.setTimeout(() => void repo.setMeta(PREFS_KEY, prefs), 300);
    return () => window.clearTimeout(t);
  }, [repo, prefs]);

  const onSlot = (tool: SizeTool, what: 'color' | 'size', i: number, anchor: DOMRect) => {
    if (tool === 'eraser' || tool === 'tape') {
      if (prefs[tool].size === i) setEditor({ kind: 'size', tool, slot: i, anchor });
      else setPrefs((x) => (tool === 'tape' ? { ...x, tape: { ...x.tape, size: i } } : { ...x, eraser: { ...x.eraser, size: i as 0 | 1 | 2 } }));
      return;
    }
    const p = prefs.presets[tool];
    if (what === 'size') {
      if (p.size === i) setEditor({ kind: 'size', tool, slot: i, anchor });
      else setPrefs((x) => selectSize(x, tool, i));
      return;
    }
    const selected = tool === 'text' ? p.colors[i] === text.color : p.color === i;
    if (selected) { setEditor({ kind: 'color', tool, slot: i, anchor }); return; }
    setPrefs((x) => selectColor(x, tool, i));
    if (tool === 'text') text.setColor(p.colors[i]);
  };

  const editColor = (tool: PresetTool, slot: number, hex: string) => {
    setPrefs((x) => setColorSlot(x, tool, slot, hex));
    if (tool === 'text') text.setColor(hex);
  };
  const editSize = (tool: SizeTool, slot: number, v: number) => setPrefs((x) => setSizeSlot(x, tool, slot, v));

  return { prefs, setPrefs, editor, setEditor, onSlot, editColor, editSize };
}
