import { describe, expect, it } from 'vitest';
import type { CustomTemplate } from '../model/paper';
import type { Asset } from '../model/types';
import { memoryBackend } from './backend';
import { readBackup, restoreBackup, writeBackup } from './backup';
import { addTemplate, isTemplate, mergeTemplates, removeTemplate, renameTemplate } from './customTemplates';
import { Repo } from './repo';

const tpl = (id: string, assetId = `a-${id}`): CustomTemplate => ({ id, name: id.toUpperCase(), assetId, kind: 'pdf', pageIndex: 0, w: 595, h: 842 });
const asset = (id: string): Asset => ({ id, kind: 'image', blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), name: `${id}.png`, bytes: 3, createdAt: 1 });

describe('custom template bookkeeping', () => {
  it('adds, renames, removes and merges', () => {
    let l = addTemplate([], tpl('a'));
    l = addTemplate(l, tpl('b'));
    l = addTemplate(l, { ...tpl('a'), name: 'again' });
    expect(l.map((t) => t.id)).toEqual(['b', 'a']);
    expect(renameTemplate(l, 'b', '  Form ')[0].name).toBe('Form');
    expect(renameTemplate(l, 'b', '   ')[0].name).toBe('B');
    expect(removeTemplate(l, 'b').map((t) => t.id)).toEqual(['a']);
    expect(mergeTemplates([{ ...tpl('a'), name: 'mine' }], [tpl('a'), tpl('c')]).map((t) => [t.id, t.name]))
      .toEqual([['a', 'mine'], ['c', 'C']]);
    expect(isTemplate(tpl('x'))).toBe(true);
    expect(isTemplate({ ...tpl('x'), kind: 'zip' })).toBe(false);
    expect(isTemplate({ id: 'x' })).toBe(false);
  });

  it('keeps template assets alive and pages working after the template is deleted', async () => {
    const r = new Repo(memoryBackend());
    await Promise.all(['a-t1', 'a-t2', 'loose'].map((id) => r.saveAsset(asset(id))));
    await r.addCustomTemplate(tpl('t1'));
    await r.addCustomTemplate({ ...tpl('t2'), kind: 'image', pageIndex: undefined });
    await r.renameCustomTemplate('t1', 'Lab form');
    expect((await r.customTemplates()).map((t) => t.name)).toEqual(['Lab form', 'T2']);
    const nb = await r.createNotebook({ title: 'N', folderId: null, w: 595, h: 842, paper: { template: 'blank', color: 'white', image: { assetId: 'a-t2' } }, coverColor: '#000', coverDesign: 'waves' });
    expect(nb.cover).toEqual({ color: '#000', design: 'waves' });
    expect(await r.purgeAssets()).toEqual(['loose']);
    await r.deleteCustomTemplate('t2');
    await r.deleteCustomTemplate('t1');
    expect(await r.customTemplates()).toEqual([]);
    expect(await r.purgeAssets()).toEqual(['a-t1']); // a-t2 still used by the page
    expect(await r.hasAsset('a-t2')).toBe(true);
  });
});

describe('backup with custom templates', () => {
  it('round-trips templates.json and merges on restore', async () => {
    const r = new Repo(memoryBackend());
    await r.saveAsset(asset('a-t1'));
    await r.addCustomTemplate(tpl('t1'));
    const parsed = await readBackup(await writeBackup(r.b, {}, 1000));
    expect(parsed.templates).toEqual([tpl('t1')]);
    const empty = memoryBackend();
    await restoreBackup(empty, parsed);
    const r2 = new Repo(empty);
    expect(await r2.customTemplates()).toEqual([tpl('t1')]);
    expect(await r2.hasAsset('a-t1')).toBe(true);
    await r2.addCustomTemplate(tpl('t9'));
    await restoreBackup(empty, parsed);
    expect((await r2.customTemplates()).map((t) => t.id)).toEqual(['t1', 't9']);
  });
});
