import { describe, expect, it } from 'vitest';
import { ACH_CATS, ACHIEVEMENTS, newlyEarned } from '../../src/sim/achievements';
import { ensureKingdom } from '../../src/sim/kingdom';
import { ACHIEVEMENTS_KEY, deserialize, loadAchievements, saveAchievements, serialize } from '../../src/sim/save';
import { marketTrade } from '../../src/sim/market';
import { dailyArmy } from '../../src/sim/army';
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
  it('each one sits in a known category, none empty; the challenges are 16', () => {
    for (const a of ACHIEVEMENTS) expect(ACH_CATS).toContain(a.cat);
    for (const c of ACH_CATS) expect(ACHIEVEMENTS.some((a) => a.cat === c)).toBe(true);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'challenge')).toHaveLength(16);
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

describe('the challenges and the game’s record', () => {
  const king = () => { const s = newGame(3); s.rank = 'kingdom'; for (const n of s.neighbors) n.absorbed = 'conquest'; ensureKingdom(s); return s; };
  it('Béatitude: a king whose people were never below 50, since the founding', () => {
    const s = king();
    s.stats.minMood = 60;
    expect(newlyEarned(s, {})).toContain('beatitude');
    s.stats.minMood = 40;
    expect(newlyEarned(s, {})).not.toContain('beatitude');
    s.stats.minMood = 60; s.stats.clean = false;
    expect(newlyEarned(s, {})).not.toContain('beatitude');
  });
  it('Domination: every neighbour taken by the sword, every town subdued', () => {
    const s = king();
    expect(newlyEarned(s, {})).not.toContain('domination');
    for (const t of s.kingdom!.towns) t.status = 'dominated';
    expect(newlyEarned(s, {})).toContain('domination');
    s.neighbors[0].absorbed = 'union';
    expect(newlyEarned(s, {})).not.toContain('domination');
  });
  it('the spices bought are counted: at the market, by the events', () => {
    const s = newGame(3);
    s.rank = 'city'; s.res.gold = 5000;
    for (let i = 0; i < 10; i++) marketTrade(s, 'spice', 'buy');
    expect(s.stats.spiceBought).toBe(100);
    expect(newlyEarned(s, {})).toContain('spices');
  });
  it('a game saved before the record cannot win the « never… » challenges', () => {
    const s = newGame(3);
    const old = JSON.parse(serialize(s));
    delete old.stats;
    expect(deserialize(JSON.stringify(old)).stats.clean).toBe(false);
    expect(newGame(3).stats.clean).toBe(true);
  });
  it('the captain comes as soon as the arsenal stands', () => {
    const s = newGame(3);
    s.rank = 'city';
    s.buildings.push({ id: s.nextId++, type: 'arsenal', x: 2, y: 2, built: true, progress: 20 });
    dailyArmy(s);
    expect(s.events.pending?.id).toBe('captain_settles');
  });
});
