import { useState } from 'react';
import { TEMPLATE_GROUPS, type CustomTemplate, type PaperChoice, type TemplateGroup } from '../../model/paper';
import type { PaperColor, Template } from '../../model/types';
import { customPaper, previewPage, PreviewImg, type CustomTemplates } from '../customTemplates';
import { MoreIcon, PlusIcon, TrashIcon } from '../icons';
import { RenameSheet } from '../library/Dialogs';
import { GroupIcon } from '../paperIcons';
import { S } from '../strings';
import { MenuItem, Popover } from './Overlay';
import { PaperThumb } from './Swatches';

/** A template picker value: a built-in template, or a custom one (its background). */
export interface PaperPick { template: Template; custom?: CustomTemplate }

export const pickChoice = (p: PaperPick, color: PaperColor): PaperChoice =>
  (p.custom ? { kind: 'custom', tpl: p.custom, color } : { kind: 'builtin', template: p.template, color });

type Tab = TemplateGroup | 'custom';
const TABS: Tab[] = ['basic', 'writing', 'planners', 'music', 'custom'];
const groupOf = (p: PaperPick): Tab =>
  (p.custom ? 'custom' : (Object.keys(TEMPLATE_GROUPS) as TemplateGroup[]).find((g) => TEMPLATE_GROUPS[g].includes(p.template)) ?? 'basic');

/** Grid of live template previews in icon tabs; previews use the page size `size`. */
export function TemplatePicker({ value, color, size, customs, onPick }: {
  value: PaperPick; color: PaperColor; size: { w: number; h: number }; customs: CustomTemplates; onPick(p: PaperPick): void;
}) {
  const [tab, setTab] = useState<Tab>(() => groupOf(value));
  const [menu, setMenu] = useState<{ t: CustomTemplate; rect: DOMRect } | null>(null);
  const [renaming, setRenaming] = useState<CustomTemplate | null>(null);
  const k = 44 / Math.max(size.w, size.h * 0.72);
  const tw = Math.round(size.w * k);
  return (
    <div className="tpl-picker">
      <div className="tpl-tabs" role="tablist" aria-label={S.paper}>
        {TABS.map((g) => (
          <button key={g} type="button" role="tab" aria-selected={tab === g} aria-label={S.templateGroups[g]} title={S.templateGroups[g]}
            className="chip" onClick={() => setTab(g)}><GroupIcon group={g} /></button>
        ))}
      </div>
      <div className="tpl-grid" role="radiogroup" aria-label={S.templateGroups[tab]}>
        {tab !== 'custom' ? TEMPLATE_GROUPS[tab].map((t) => (
          <button key={t} type="button" role="radio" aria-checked={!value.custom && value.template === t} aria-label={S.templates[t]}
            className="tile tpl-tile" onClick={() => onPick({ template: t })}>
            <PaperThumb paper={{ template: t, color }} w={size.w} h={size.h} width={tw} />
            <small>{S.templates[t]}</small>
          </button>
        )) : <>
          {customs.list.map((c) => (
            <div key={c.id} className="tpl-custom">
              <button type="button" role="radio" aria-checked={value.custom?.id === c.id} aria-label={c.name}
                className="tile tpl-tile" onClick={() => onPick({ template: 'blank', custom: c })}>
                <PreviewImg page={previewPage(c.id, c.w, c.h, customPaper(c))} width={Math.round((44 * c.w) / Math.max(c.w, c.h * 0.72))} />
                <small>{c.name}</small>
              </button>
              <button type="button" className="tpl-more" aria-label={S.more}
                onClick={(e) => setMenu({ t: c, rect: e.currentTarget.getBoundingClientRect() })}><MoreIcon /></button>
            </div>
          ))}
          <button type="button" className="tile tpl-tile" aria-label={S.addTemplate}
            onClick={() => customs.open((c) => onPick({ template: 'blank', custom: c }))}>
            <span className="tpl-add"><PlusIcon /></span><small>{S.addTemplate}</small>
          </button>
        </>}
      </div>
      {menu && (
        <Popover anchor={menu.rect} onClose={() => setMenu(null)} label={menu.t.name}>
          <MenuItem label={S.rename} onClick={() => { setRenaming(menu.t); setMenu(null); }} />
          <MenuItem icon={<TrashIcon />} label={S.delete} danger onClick={() => { customs.remove(menu.t.id); setMenu(null); }} />
        </Popover>
      )}
      {renaming && <RenameSheet value={renaming.name} onClose={() => setRenaming(null)} onSave={(v) => customs.rename(renaming.id, v)} />}
    </div>
  );
}
