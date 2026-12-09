import { describe, expect, it } from 'vitest';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { seasonalDiplomacy } from '../../src/sim/diplomacy';
import {
  appointProvost, buildInVillage, delivery, DOMAIN, foundVillage, freeSites, giftVillage, moodTarget, recallProvost, requisition,
  requisitionedBuilders, seasonalDomain, setVillageTax, setVillageYield, settleRevolt, villageFeast, villagesOf,
} from '../../src/sim/domain';
import { economyTick } from '../../src/sim/economy';
import { ensureKingdom } from '../../src/sim/kingdom';
import { isFamily } from '../../src/sim/people';
import { createRng } from '../../src/sim/rng';
import { deserialize, serialize } from '../../src/sim/save';
import { makeVillager, newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';

const town = (): GameState => {
  const s = newGame(3);
  for (const n of s.neighbors) n.absorbed = 'union';
  s.rank = 'city';
  s.res.gold = 2000; s.res.food = 500; s.res.beer = 100;
  ensureKingdom(s);
  return s;
};
const toDay = (s: GameState, d: number) => { s.tick = d * TICKS_PER_DAY; };
const rng = () => createRng(7);

describe('the villages of the domain', () => {
  it('the absorbed neighbours are the first, on their sites; older kingdoms get them on loading', () => {
    const s = town();
    const vs = villagesOf(s);
    expect(vs.map((v) => v.name)).toEqual(s.neighbors.map((n) => n.name));
    expect(vs.map((v) => v.site)).toEqual([0, 1, 2]);
    expect(vs.every((v) => v.origin === 'neighbor')).toBe(true);
    delete (s.kingdom as Partial<NonNullable<GameState['kingdom']>>).villages;
    expect(villagesOf(deserialize(serialize(s)))).toHaveLength(3);
  });

  it('a village is founded on free land for écus and a family of the town', () => {
    const s = town();
    expect(freeSites(s)).toEqual([3, 4, 5]);
    const before = s.villagers.length;
    expect(foundVillage(s, 4, rng()).ok).toBe(true);
    expect(s.res.gold).toBe(2000 - DOMAIN.found.gold);
    expect(s.villagers.length).toBe(before - DOMAIN.found.family);
    const v = villagesOf(s).at(-1)!;
    expect(v).toMatchObject({ site: 4, pop: DOMAIN.found.pop, mood: DOMAIN.found.mood, origin: 'founded' });
    expect(foundVillage(s, 4, rng())).toEqual({ ok: false, reason: 'site' });
    const poor = town(); poor.res.gold = 100;
    expect(foundVillage(poor, 3, rng())).toEqual({ ok: false, reason: 'gold' });
    const few = town();
    few.villagers = few.villagers.filter((x) => x.role !== null || isFamily(few, x)).concat(few.villagers.filter((x) => x.role === null && !isFamily(few, x)).slice(0, 2));
    expect(foundVillage(few, 3, rng())).toEqual({ ok: false, reason: 'family' });
  });

  it('a family that leaves is ordinary folk: never a notable, never the chief’s family', () => {
    const s = town();
    const kept = s.villagers.filter((v) => v.role !== null || isFamily(s, v)).map((v) => v.id);
    foundVillage(s, 3, rng());
    for (const id of kept) expect(s.villagers.some((v) => v.id === id)).toBe(true);
  });

  it('delivers each season: more with a heavy tax or a mill, less when gloomy, nothing in revolt', () => {
    const s = town();
    const v = villagesOf(s)[0];
    Object.assign(v, { pop: 10, mood: 50, tax: 'normal', yields: 'food' });
    expect(delivery(s, v)).toBe(40);
    v.tax = 'high'; expect(delivery(s, v)).toBe(60);
    v.tax = 'normal'; v.mood = 20; expect(delivery(s, v)).toBe(20);
    v.mood = 50; v.built.push('mill'); expect(delivery(s, v)).toBe(50);
    v.revolt = true; expect(delivery(s, v)).toBe(0);
    v.revolt = false; v.built = [];
    s.res.food = 0; // room in the stores
    const food = s.res.food;
    for (const w of villagesOf(s)) if (w !== v) w.yields = 'gold';
    toDay(s, 8);
    seasonalDomain(s, rng());
    expect(s.res.food).toBeGreaterThan(food);
  });

  it('happiness moves toward what the village is given', () => {
    const s = town();
    const v = villagesOf(s)[0];
    v.tax = 'normal';
    expect(moodTarget(s, v)).toBe(DOMAIN.base);
    v.built.push('chapel'); expect(moodTarget(s, v)).toBe(DOMAIN.base + 10);
    v.tax = 'low'; expect(moodTarget(s, v)).toBe(DOMAIN.base + 20);
    v.tax = 'high'; expect(moodTarget(s, v)).toBe(DOMAIN.base + 10 - 15);
    v.mood = 80;
    toDay(s, 8);
    seasonalDomain(s, rng());
    expect(v.mood).toBe(75);
  });

  it('a happy village grows, a gloomy one shrinks', () => {
    const s = town();
    const [a, b] = villagesOf(s);
    Object.assign(a, { pop: 12, mood: 65 }); Object.assign(b, { pop: 12, mood: 25 });
    toDay(s, 8);
    seasonalDomain(s, rng());
    expect(a.pop).toBe(13); expect(b.pop).toBe(11);
    Object.assign(a, { pop: DOMAIN.maxPop, mood: 65 }); Object.assign(b, { pop: DOMAIN.minPop, mood: 25 });
    seasonalDomain(s, rng());
    expect(a.pop).toBe(DOMAIN.maxPop); expect(b.pop).toBe(DOMAIN.minPop);
  });

  it('pushed too far, it rises; crushed, appeased or let go', () => {
    const s = town();
    const v = villagesOf(s)[0];
    v.mood = 10;
    toDay(s, 8);
    seasonalDomain(s, rng());
    expect(v.revolt).toBe(true);
    expect(s.events.pending?.id).toBe('village_revolt');
    expect(s.events.pending?.village).toBe(v.id);
    const pop = v.pop;
    settleRevolt(s, v.id, 'crush', rng());
    expect(v).toMatchObject({ revolt: false, mood: 40, pop: pop - 2 });
    v.revolt = true;
    settleRevolt(s, v.id, 'concede', rng());
    expect(v.revolt).toBe(false); expect(v.tax).toBe('low');
    expect(setVillageTax(s, v.id, 'high')).toEqual({ ok: false, reason: 'concession' });
    v.revolt = true;
    settleRevolt(s, v.id, 'release', rng());
    expect(villagesOf(s).some((x) => x.id === v.id)).toBe(false);
    expect(freeSites(s)).not.toContain(v.site);
    toDay(s, 8 + DOMAIN.lostDays);
    seasonalDomain(s, rng());
    expect(freeSites(s)).toContain(v.site);
  });

  it('the council’s levers', () => {
    const s = town();
    const v = villagesOf(s)[0];
    toDay(s, 40);
    expect(setVillageTax(s, v.id, 'high').ok).toBe(true); expect(v.tax).toBe('high');
    expect(setVillageYield(s, v.id, 'stone').ok).toBe(true); expect(v.yields).toBe('stone');
    expect(setVillageYield(s, v.id, 'wood')).toEqual({ ok: false, reason: 'cooldown' });
    v.pop = 12;
    expect(requisition(s, v.id).ok).toBe(true);
    expect(requisitionedBuilders(s)).toBe(DOMAIN.requisition.men);
    expect(requisition(s, v.id)).toEqual({ ok: false, reason: 'cooldown' });
    toDay(s, 48);
    seasonalDomain(s, rng());
    expect(requisitionedBuilders(s)).toBe(0);
    const w = villagesOf(s)[1]; w.pop = 5;
    expect(requisition(s, w.id)).toEqual({ ok: false, reason: 'pop' });
    const m = v.mood, food = s.res.food;
    expect(giftVillage(s, v.id, 'food').ok).toBe(true);
    expect(s.res.food).toBe(food - DOMAIN.gift.food); expect(v.mood).toBe(m + DOMAIN.gift.mood);
    expect(giftVillage(s, v.id, 'gold')).toEqual({ ok: false, reason: 'cooldown' });
    const beer = s.res.beer;
    expect(villageFeast(s, v.id).ok).toBe(true);
    expect(s.res.beer).toBe(beer - DOMAIN.feast.beer); expect(v.mood).toBe(Math.min(100, m + DOMAIN.gift.mood + DOMAIN.feast.mood));
    const gold = s.res.gold;
    expect(buildInVillage(s, v.id, 'mill').ok).toBe(true);
    expect(s.res.gold).toBe(gold - DOMAIN.works.mill);
    expect(buildInVillage(s, v.id, 'mill')).toEqual({ ok: false, reason: 'built' });
  });

  it('a provost leaves the town to govern the village, and comes back when recalled', () => {
    const s = town();
    const v = villagesOf(s)[0];
    const adult = s.villagers.find((x) => x.role === null && !isFamily(s, x) && x.birthDay < -16 * DAYS_PER_YEAR)!;
    const child = s.villagers.find((x) => x.birthDay > -10 * DAYS_PER_YEAR)!;
    expect(appointProvost(s, v.id, child.id)).toEqual({ ok: false, reason: 'notAdult' });
    expect(appointProvost(s, v.id, adult.id).ok).toBe(true);
    expect(s.villagers.includes(adult)).toBe(false);
    expect(v.provost?.id).toBe(adult.id);
    adult.traits = ['courtly'];
    expect(moodTarget(s, v)).toBe(DOMAIN.base + DOMAIN.courtly);
    expect(recallProvost(s, v.id).ok).toBe(true);
    expect(s.villagers.some((x) => x.id === adult.id)).toBe(true);
    expect(v.provost).toBeNull();
  });

  it('young people come to town once a year from a happy village', () => {
    const s = town();
    for (let i = 0; i < 4; i++) { const p = findSpot(s, 'hut', true)!; placeBuilding(s, 'hut', p.x, p.y)!.built = true; }
    for (const v of villagesOf(s)) v.mood = 40;
    villagesOf(s)[0].mood = 75;
    const before = s.villagers.length;
    toDay(s, DAYS_PER_YEAR);
    seasonalDomain(s, rng());
    expect(s.villagers.length).toBe(before + DOMAIN.youths.n);
  });

  it('a conquered neighbour pays no tribute once it is a village of the town', () => {
    const s = town();
    s.neighbors[0].absorbed = 'conquest';
    const gold = s.res.gold;
    seasonalDiplomacy(s, rng());
    expect(s.res.gold).toBe(gold);
  });

  it('the men requisitioned build in town', () => {
    const s = town();
    const v = villagesOf(s)[0]; v.pop = 12;
    for (const x of s.villagers) x.job = 'farmer';
    const p = findSpot(s, 'hut', true)!;
    const site = placeBuilding(s, 'hut', p.x, p.y)!;
    requisition(s, v.id);
    for (let i = 0; i < TICKS_PER_DAY; i++) economyTick(s);
    expect(site.progress).toBeGreaterThan(0);
  });

  it('a stranger to the town cannot be made provost; makeVillager stays the town’s', () => {
    const s = town();
    const v = villagesOf(s)[0];
    const outsider = makeVillager(s, rng(), { ageYears: 30 });
    expect(appointProvost(s, v.id, outsider.id)).toEqual({ ok: false, reason: 'notAdult' });
  });
});
