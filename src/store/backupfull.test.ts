/** Backup → wipe → restore with every record type the app stores today (final regression pass). */
import { describe, expect, it } from 'vitest';
import type { Asset, Folder, Item, Notebook, Page } from '../model/types';
import type { Clip, StudyRecord } from '../model/media';
import type { ElementCollection } from '../model/elements';
import { CUSTOM_TEMPLATES_KEY, type CustomTemplate } from '../model/paper';
import { memoryBackend, type Backend, type StoreName } from './backend';
import { readBackup, restoreBackup, writeBackup } from './backup';
import { TAPE_PATTERNS_KEY, type TapePatternRec } from './elements';
import { scrollKey } from '../ink/paging';

const paper = { template: 'grid', color: 'cream' } as const;
const style = { font: 'sans', fontSize: 16, color: '#1d1d1f', bold: false, italic: false, align: 'left', bg: null } as const;
const items: Item[] = [
  { type: 'stroke', id: 'pc', tool: 'pencil', style: 'soft', color: '#333', size: 2, pts: [1, 1, 0.4, 9, 9, 0.6], rec: { clipId: 'c1', t: 1200 } },
  { type: 'stroke', id: 'ds', tool: 'pen', style: 'ball', dash: 'dotted', pressure: 0, taper: 0.3, color: '#00f', size: 3, pts: [0, 0, 0.5, 5, 5, 0.5], locked: true },
  { type: 'shape', id: 'st', shape: 'star', x: 1, y: 2, w: 30, h: 30, rotation: 0, color: '#c00', size: 2, link: { kind: 'url', url: 'https://example.org' } } as Item,
  { type: 'tape', id: 'tp', pts: [0, 0, 100, 0], size: 20, pattern: 'solid', image: 'tapeimg', color: '#000', revealed: true },
  { type: 'textmark', id: 'tm', kind: 'highlight', color: '#ff0', rects: [{ x: 1, y: 2, w: 30, h: 8 }], text: 'deltoid', link: { kind: 'page', notebookId: 'b1', pageId: 'bp' } },
  { type: 'text', id: 'rt', x: 10, y: 60, w: 160, rotation: 0, text: 'A', ...style, bg: '#fff',
    rich: { paras: [{ runs: [{ text: 'A', b: true, link: { kind: 'url', url: 'https://a.b' } }], list: 'check', checked: true }], strikeDone: true } } as Item,
  { type: 'note', id: 'nt', x: 200, y: 20, w: 170, h: 170, rotation: 0.1, color: '#fde68a', shape: 'square', collapsed: false, text: '便條', style,
    ink: [{ type: 'stroke', id: 'ns', tool: 'pen', color: '#111', size: 2, pts: [5, 5, 0.5, 20, 20, 0.5] }] } as Item,
  { type: 'table', id: 'tb', x: 20, y: 300, rotation: 0, cols: [80], rows: [24], header: true, banded: false, borderColor: '#888', borderWidth: 1, style, cells: [[{ text: 'x' }]] } as Item,
  { type: 'image', id: 'im', assetId: 'img1', x: 0, y: 0, w: 50, h: 40, rotation: 0.2, crop: { x: 0.1, y: 0, w: 0.8, h: 1 } },
];

const blob = (n: number, type: string) => new Blob([new Uint8Array([n, n + 1, n + 2])], { type });
const asset = (id: string, kind: Asset['kind'], type: string, n: number): Asset => ({ id, kind, blob: blob(n, type), name: id, bytes: 3, createdAt: 1 });

async function seed(b: Backend) {
  const folders: Folder[] = [{ id: 'f1', name: 'PT', parentId: null, color: '#3d5a80', icon: 'heart', createdAt: 1, updatedAt: 1 }];
  const lock = { algo: 'pbkdf2-sha256' as const, salt: 'aa', iter: 10, hash: 'bb', hint: 'h' };
  const notebooks: Notebook[] = [
    { id: 'n1', title: '筆記', folderId: 'f1', cover: { color: '#c8553d', design: 'linen' }, pageIds: ['p1', 'p2'], paper, favorite: true, kind: 'notebook', lock, createdAt: 1, updatedAt: 3 },
    { id: 'b1', title: '白板', folderId: null, cover: { color: '#222' }, pageIds: ['bp'], paper, favorite: false, kind: 'board', createdAt: 1, updatedAt: 3 },
  ];
  const pages: Page[] = [
    { id: 'p1', notebookId: 'n1', w: 595, h: 842, paper: { ...paper, rotation: 90, pdf: { assetId: 'pdf1', pageIndex: 2 } }, items, bookmarked: true, updatedAt: 3 },
    { id: 'p2', notebookId: 'n1', w: 842, h: 595, paper: { template: 'flashcard', color: 'white', image: { assetId: 'tpl' } }, items: [], updatedAt: 3 },
    { id: 'bp', notebookId: 'b1', w: 24000, h: 24000, paper, items: [items[0]], board: true, updatedAt: 3 },
  ];
  const assets = [asset('pdf1', 'pdf', 'application/pdf', 1), asset('img1', 'image', 'image/png', 2), asset('tapeimg', 'image', 'image/png', 3),
    asset('tpl', 'image', 'image/jpeg', 4), asset('aud', 'audio', 'audio/mp4', 5), asset('elimg', 'image', 'image/png', 6)];
  const clips: Clip[] = [{ id: 'c1', notebookId: 'n1', name: '講座', assetId: 'aud', startedAt: 100, durationMs: 60000, mime: 'audio/mp4', updatedAt: 3 }];
  const study: StudyRecord[] = [{ id: 'n1', notebookId: 'n1', cards: { p2: { pageId: 'p2', ease: 2.5, intervalDays: 3, due: 20000, reps: 2, lapses: 0, last: 9, step: 0 } }, days: { 20000: 4 }, options: { order: 'shuffle', newPerSession: 5, all: true }, updatedAt: 3 }];
  const elements: ElementCollection[] = [{ id: 'e1', name: '我的', order: 0, createdAt: 1, updatedAt: 2,
    elements: [{ id: 'u1', name: 'x', items: [{ type: 'image', id: 'ei', assetId: 'elimg', x: 0, y: 0, w: 5, h: 5, rotation: 0 }], w: 5, h: 5 }] } as unknown as ElementCollection];
  const templates: CustomTemplate[] = [{ id: 't1', name: 'Mine', assetId: 'tpl', kind: 'image', w: 595, h: 842 }];
  const patterns: TapePatternRec[] = [{ id: 'tp1', assetId: 'tapeimg', createdAt: 1 }];
  await b.putMany('folders', folders);
  await b.putMany('notebooks', notebooks);
  await b.putMany('pages', pages);
  await b.putMany('assets', assets);
  await b.putMany('clips', clips);
  await b.putMany('study', study);
  await b.putMany('elements', elements);
  await b.put('meta', templates, CUSTOM_TEMPLATES_KEY);
  await b.put('meta', patterns, TAPE_PATTERNS_KEY);
  await b.put('meta', 'hpaged', scrollKey('n1'));
}

async function dump(b: Backend) {
  const out: Record<string, unknown> = {};
  for (const s of ['folders', 'notebooks', 'pages', 'clips', 'study', 'elements'] as StoreName[]) {
    out[s] = (await b.getAll<{ id: string }>(s)).sort((a, c) => a.id.localeCompare(c.id));
  }
  const assets = await b.getAll<Asset>('assets');
  out.assets = await Promise.all(assets.sort((a, c) => a.id.localeCompare(c.id)).map(async (a) => ({ ...a, blob: [a.blob.type, [...new Uint8Array(await a.blob.arrayBuffer())]] })));
  out.templates = await b.get('meta', CUSTOM_TEMPLATES_KEY);
  out.patterns = await b.get('meta', TAPE_PATTERNS_KEY);
  out.scroll = await b.get('meta', scrollKey('n1'));
  return out;
}

describe('full backup round trip', () => {
  it('every record type deep-equals after backup → wipe → restore', async () => {
    const a = memoryBackend();
    await seed(a);
    const before = await dump(a);
    const file = await writeBackup(a);
    const fresh = memoryBackend(); // the wiped library
    await restoreBackup(fresh, await readBackup(file));
    expect(await dump(fresh)).toEqual(before);
  });

  it('restoring into a diverged library keeps the newer side of each record and adds the rest', async () => {
    const a = memoryBackend();
    await seed(a);
    const file = await writeBackup(a);
    const p1 = (await a.get<Page>('pages', 'p1'))!;
    await a.put('pages', { ...p1, items: [], updatedAt: 50 }); // edited after the backup
    await a.put('notebooks', { id: 'n9', title: 'new', folderId: null, cover: { color: '#000' }, pageIds: [], paper, favorite: false, createdAt: 9, updatedAt: 9 });
    await a.remove('clips', ['c1']);
    const sum = await restoreBackup(a, await readBackup(file));
    expect((await a.get<Page>('pages', 'p1'))!.items).toEqual([]);
    expect(await a.get('notebooks', 'n9')).toBeTruthy();
    expect(await a.get('clips', 'c1')).toBeTruthy();
    expect(sum.added).toBeGreaterThanOrEqual(1);
  });

  it('a one-notebook backup carries its custom tape and template images and recording', async () => {
    const a = memoryBackend();
    await seed(a);
    const parsed = await readBackup(await writeBackup(a, { notebookId: 'n1' }));
    expect(parsed.assets.map((x) => x.id).sort()).toEqual(['aud', 'img1', 'pdf1', 'tapeimg', 'tpl']);
    expect(parsed.clips.map((c) => c.id)).toEqual(['c1']);
    expect(parsed.study.map((s) => s.id)).toEqual(['n1']);
  });

  it('scroll mode travels with its notebook and follows the notebook record on merge', async () => {
    const a = memoryBackend();
    await seed(a);
    const parsed = await readBackup(await writeBackup(a, { notebookId: 'n1' }));
    expect(parsed.scroll).toEqual([{ id: 'n1', mode: 'hpaged' }]);
    // Same notebook version here: the local choice stays.
    await a.put('meta', 'vertical', scrollKey('n1'));
    await restoreBackup(a, parsed);
    expect(await a.get('meta', scrollKey('n1'))).toBe('vertical');
    // Older notebook here: the backup's notebook wins, and its scroll mode with it.
    const n1 = (await a.get<Notebook>('notebooks', 'n1'))!;
    await a.put('notebooks', { ...n1, updatedAt: 1 });
    await restoreBackup(a, parsed);
    expect(await a.get('meta', scrollKey('n1'))).toBe('hpaged');
    // No mode set here: taken as is.
    const fresh = memoryBackend();
    await restoreBackup(fresh, parsed);
    expect(await fresh.get('meta', scrollKey('n1'))).toBe('hpaged');
  });
});
