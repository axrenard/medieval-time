import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, newlyEarned } from '../../src/sim/achievements';
import { ensureKingdom } from '../../src/sim/kingdom';
import { ACHIEVEMENTS_KEY, loadAchievements, saveAchievements } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';

const fakeStorage = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } } as Storage;
};

describe('achievements', () => {
  it('a fresh hamlet has earned nothing; each one has a single id', () => {
    expect(newlyEarned(newGame(3), {})).toEqual([]);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
  it('a town earns the ranks on its way, once', () => {
    const s = newGame(3);
    s.rank = 'city';
    for (const n of s.neighbors) n.absorbed = 'union';
    ensureKingdom(s);
    const got = newlyEarned(s, {});
    expect(got).toEqual(expect.arrayContaining(['village', 'bourg', 'city', 'union']));
    expect(got).not.toContain('kingdom');
    expect(newlyEarned(s, Object.fromEntries(got.map((id) => [id, '2026-12-01'])))).toEqual([]);
  });
  it('are kept for the player, apart from the saves; a broken record is ignored', () => {
    const st = fakeStorage();
    expect(loadAchievements(st)).toEqual({});
    saveAchievements(st, { village: '2026-12-01' });
    expect(loadAchievements(st)).toEqual({ village: '2026-12-01' });
    st.setItem(ACHIEVEMENTS_KEY, '{oops');
    expect(loadAchievements(st)).toEqual({});
  });
});
