import { useEffect, useRef } from 'react';
import type { Repo } from '../../store';
import { PlusIcon } from '../icons';
import { CloseIcon, HomeIcon } from '../navIcons';
import { go } from '../router';
import { S } from '../strings';
import { tabs, useTabs } from '../tabStore';

/** Slim strip of open notebooks at the very top of the notebook screen. */
export function TabStrip({ repo, current }: { repo: Repo; current: string }) {
  const { state, titles } = useTabs();
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    for (const id of state.ids) {
      if (!titles.has(id)) void repo.notebook(id).then((n) => { if (n) tabs.setTitle(id, n.title); });
    }
  }, [repo, state.ids, titles]);

  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [current, state.ids.length]);

  const close = (id: string) => {
    const next = tabs.close(id);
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
          <div key={id} className="tab" role="tab" aria-selected={id === current}>
            <button type="button" className="tab-title" onClick={() => { if (id !== current) go({ name: 'notebook', id }); }}>
              {titles.get(id) || S.untitled}
            </button>
            <button type="button" className="tab-x" aria-label={S.closeTab} onClick={() => close(id)}><CloseIcon /></button>
          </div>
        ))}
      </div>
      <button type="button" className="tab-btn" aria-label={S.openAnother} onClick={() => go({ name: 'library', folderId: null })}>
        <PlusIcon />
      </button>
    </div>
  );
}
