import { useEffect, useRef, useState } from 'react';
import type { Repo } from '../../store';
import { SplitIcon } from '../b12bIcons';
import { MenuItem, Popover } from '../common/Overlay';
import { useLongPress } from '../common/useLongPress';
import { PlusIcon } from '../icons';
import { CloseIcon, HomeIcon } from '../navIcons';
import { go } from '../router';
import { S } from '../strings';
import { tabs, useTabs } from '../tabStore';
import { SplitPicker } from '../split/SplitPicker';
import { split, useSplit } from '../split/splitStore';
import { other, survivor } from '../split/splitState';

/** Opens `other` beside `current` (split view; `other` takes focus). */
export function openBeside(current: string, other: string): void {
  split.dispatch({ type: 'openBeside', current, other });
  go({ name: 'notebook', id: other });
}

function Tab({ id, title, selected, onPick, onClose, onMenu }: {
  id: string; title: string; selected: boolean; onPick(id: string): void; onClose(id: string): void; onMenu(id: string, r: DOMRect): void;
}) {
  const press = useLongPress(() => onPick(id), (r) => onMenu(id, r));
  return (
    <div className="tab" role="tab" aria-selected={selected}>
      <button type="button" className="tab-title" {...press}>{title}</button>
      <button type="button" className="tab-x" aria-label={S.closeTab} onClick={() => onClose(id)}><CloseIcon /></button>
    </div>
  );
}

/** Slim strip of open notebooks at the very top of the notebook screen. */
export function TabStrip({ repo, current }: { repo: Repo; current: string }) {
  const { state, titles } = useTabs();
  const sp = useSplit();
  const scroller = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ id: string; r: DOMRect } | null>(null);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    for (const id of state.ids) {
      if (!titles.has(id)) void repo.notebook(id).then((n) => { if (n) tabs.setTitle(id, n.title); });
    }
  }, [repo, state.ids, titles]);

  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [current, state.ids.length]);

  const pick = (id: string) => {
    if (id === current) return;
    // Split view: a notebook not on screen replaces the focused pane.
    if (sp && !sp.ids.includes(id)) split.dispatch({ type: 'replace', id });
    go({ name: 'notebook', id });
  };
  const close = (id: string) => {
    const next = tabs.close(id);
    if (sp?.ids.includes(id)) {
      const slot = sp.ids[sp.focus] === id ? sp.focus : other(sp.focus);
      const rest = survivor(sp, slot);
      split.dispatch({ type: 'close', slot });
      if (rest !== id) { go({ name: 'notebook', id: rest }); return; }
    }
    if (id !== current) return;
    if (next.active) go({ name: 'notebook', id: next.active });
    else go({ name: 'library', folderId: tabs.home() });
  };

  return (
    <div className="tabstrip">
      <button type="button" className="tab-btn" aria-label={S.home} onClick={() => go({ name: 'library', folderId: tabs.home() })}>
        <HomeIcon />
      </button>
      <div className="tabs-scroll" ref={scroller} role="tablist" aria-label={S.tabs}>
        {state.ids.map((id) => (
          <Tab key={id} id={id} title={titles.get(id) || S.untitled} selected={id === current || !!sp?.ids.includes(id)}
            onPick={pick} onClose={close} onMenu={(i, r) => setMenu({ id: i, r })} />
        ))}
      </div>
      <button type="button" className="tab-btn" aria-label={S.split} aria-pressed={!!sp} onClick={() => setPicking(true)}>
        <SplitIcon />
      </button>
      <button type="button" className="tab-btn" aria-label={S.openAnother} onClick={() => go({ name: 'library', folderId: null })}>
        <PlusIcon />
      </button>
      {menu && (
        <Popover anchor={menu.r} onClose={() => setMenu(null)} label={titles.get(menu.id) || S.untitled}>
          <MenuItem icon={<SplitIcon />} label={S.openBeside} onClick={() => { setMenu(null); openBeside(current, menu.id); }} />
        </Popover>
      )}
      {picking && <SplitPicker repo={repo} onClose={() => setPicking(false)} onPick={(id) => { setPicking(false); openBeside(current, id); }} />}
    </div>
  );
}
