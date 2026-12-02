import { describe, expect, it } from 'vitest';
import { closeTab, EMPTY_TABS, MAX_TABS, moveTab, normalizeTabs, openTab, pruneTabs } from './tabs';

const openMany = (n: number) => {
  let s = EMPTY_TABS;
  for (let i = 0; i < n; i++) s = openTab(s, `n${i}`, i);
  return s;
};

describe('tabs', () => {
  it('opens, re-activates and keeps order', () => {
    let s = openMany(3);
    expect(s.ids).toEqual(['n0', 'n1', 'n2']);
    s = openTab(s, 'n0', 10);
    expect(s.ids).toEqual(['n0', 'n1', 'n2']);
    expect(s.active).toBe('n0');
  });

  it('caps at 8 by closing the least recently used tab', () => {
    let s = openMany(MAX_TABS);
    s = openTab(s, 'n0', 100); // n0 used recently: n1 is now the oldest
    s = openTab(s, 'x', 101);
    expect(s.ids).toHaveLength(MAX_TABS);
    expect(s.ids).not.toContain('n1');
    expect(s.ids[s.ids.length - 1]).toBe('x');
    expect(s.used.n1).toBeUndefined();
  });

  it('closes and picks a neighbour', () => {
    let s = openTab(openMany(3), 'n1', 10);
    s = closeTab(s, 'n1');
    expect(s).toMatchObject({ ids: ['n0', 'n2'], active: 'n2' });
    s = closeTab(s, 'n2');
    expect(s.active).toBe('n0');
    expect(closeTab(s, 'n0').active).toBeNull();
    expect(closeTab(s, 'missing')).toBe(s);
  });

  it('closes tabs of trashed or deleted notebooks', () => {
    const s = pruneTabs(openMany(4), new Set(['n0', 'n3']));
    expect(s.ids).toEqual(['n0', 'n3']);
    expect(s.active).toBe('n3');
  });

  it('survives a round-trip through storage (and rejects junk)', () => {
    const s = moveTab(openMany(3), 2, 0);
    expect(s.ids).toEqual(['n2', 'n0', 'n1']);
    expect(normalizeTabs(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(normalizeTabs(undefined)).toEqual(EMPTY_TABS);
    expect(normalizeTabs({ ids: ['a', 'a', 3], active: 'zz' })).toEqual({ ids: ['a'], active: null, used: { a: 0 } });
  });
});
