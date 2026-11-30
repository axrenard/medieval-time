import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { BUILDINGS } from '../../src/content/buildings';
import { findSpot, placeBuilding, progressConstruction } from '../../src/sim/build';
import { ageYears, dayOf, DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { welcomeBoost } from '../../src/sim/events';
import { activeLegacy, LEGACY, reputation, revoltDays, seasonalLegacy } from '../../src/sim/legacy';
import { happinessTarget } from '../../src/sim/population';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';

const village = (): GameState => {
  const s = newGame(1);
  s.rank = 'village';
  s.res.wood = 200; s.res.tools = 20;
  for (const v of s.villagers) v.happiness = 50;
  return s;
};

describe('what the story leaves behind', () => {
  it('the chapel bell, the relic, the stained glass and the reforms cheer everyone for good', () => {
    for (const flag of ['bell', 'relic', 'glass', 'reforms'] as const) {
      const s = village(); const v = s.villagers[0];
      const before = happinessTarget(v, s);
      s.flags[flag] = true;
      expect(happinessTarget(v, s), flag).toBe(Math.min(100, before + LEGACY.mood[flag]));
      expect(activeLegacy(s)).toContain(flag);
    }
  });
  it('a reputation for mercy draws more newcomers; harshness and a closed door, fewer', () => {
    const s = village();
    expect(reputation(s)).toBe(1);
    const base = welcomeBoost(s);
    s.flags.merciful = true;
    expect(welcomeBoost(s)).toBeCloseTo(base * 1.25);
    s.flags.merciful = false; s.flags.harsh = true; s.flags.closed_door = true;
    expect(welcomeBoost(s)).toBeCloseTo(base * 0.8 * 0.8);
  });
  it('the friar’s school teaches the children their letters every spring', () => {
    const s = village(); s.flags.school = true;
    const kids = () => s.villagers.filter((v) => ageYears(v.birthDay, dayOf(s.tick)) < 14);
    for (const k of kids()) k.traits = [];
    s.tick = DAYS_PER_YEAR * TICKS_PER_DAY; // a spring
    seasonalLegacy(s);
    expect(kids().length).toBeGreaterThan(0);
    expect(kids().every((k) => k.traits.includes('lettered'))).toBe(true);
    const t = village();
    for (const k of t.villagers) k.traits = [];
    t.tick = s.tick; seasonalLegacy(t);
    expect(t.villagers.some((v) => v.traits.includes('lettered'))).toBe(false);
  });
  it('a promised hut: building a home keeps the promise (and cheers), otherwise the families come back angry', () => {
    const quarrel = EVENTS.find((e) => e.id === 'quarrel')!;
    expect(quarrel.choices.find((c) => c.id === 'build')!.effects).toContainEqual({ later: 'promised_hut_due', days: 24 });
    expect(EVENTS.find((e) => e.id === 'promised_hut_due')?.forced).toBe(true);
    const s = village();
    s.flags.promised_hut = true;
    s.events.scheduled.push({ day: 30, id: 'promised_hut_due', subject: null, neighbor: null });
    const p = findSpot(s, 'hut')!;
    const hut = placeBuilding(s, 'hut', p.x, p.y)!;
    const mood = s.villagers[0].happiness;
    progressConstruction(s, BUILDINGS.hut.workDays);
    expect(hut.built).toBe(true);
    expect(s.flags.promised_hut).toBe(false);
    expect(s.events.scheduled.some((e) => e.id === 'promised_hut_due')).toBe(false);
    expect(s.villagers[0].happiness).toBeGreaterThan(mood);
  });
  it('the carpenter and the friar reconciled build faster together', () => {
    const c = EVENTS.find((e) => e.id === 'carpenter_cross')!.choices.find((x) => x.id === 'mediate')!;
    expect(c.effects).toContainEqual({ buff: 'fastBuild', days: 16 });
  });
  it('a married Aldric is slower to revolt', () => {
    const s = village();
    const base = revoltDays(s);
    s.flags.aldric_wed = true;
    expect(revoltDays(s)).toBeGreaterThan(base);
  });
  it('a relic draws pilgrims to the chapel', () => {
    const e = EVENTS.find((x) => x.id === 'relic_pilgrims')!;
    expect(e.when).toContainEqual({ flag: 'relic', is: true });
  });
});

describe('people on the land bought', () => {
  it('buying land from the king: one time in two, the families who lived there ask to join', { timeout: 30000 }, async () => {
    const { buyLand, LAND, SETTLERS } = await import('../../src/sim/territory');
    expect(SETTLERS.chance).toBe(0.5);
    let asked = 0;
    for (let k = 0; k < 20; k++) {
      const s = village(); s.res.gold = 500; s.lord.relation = 50; s.tick = (100 + k * 7) * TICKS_PER_DAY;
      expect(buyLand(s).ok).toBe(true);
      if (s.events.pending?.id === 'land_settlers' || s.events.scheduled.some((e) => e.id === 'land_settlers')) asked++;
      expect(s.res.gold).toBe(500 - LAND.buy.gold);
    }
    expect(asked).toBeGreaterThan(3);
    expect(asked).toBeLessThan(17);
  });
  it('the families can be welcomed, made tenants, or sent away; the king’s offer of land brings them too', () => {
    const e = EVENTS.find((x) => x.id === 'land_settlers')!;
    expect(e.forced).toBe(true);
    expect(e.choices.map((c) => c.id)).toEqual(['welcome', 'tenants', 'away']);
    expect(e.choices[0].effects).toContainEqual({ arrive: 3 });
    const offer = EVENTS.find((x) => x.id === 'land_offer')!.choices.find((c) => c.id === 'buy')!;
    expect(JSON.stringify(offer.effects)).toContain('land_settlers');
  });
});
