import { describe, expect, it } from 'vitest';
import { GUILD, HAPPY, NEEDS, PROD } from '../../src/content/balance';
import { BUILDINGS } from '../../src/content/buildings';
import { canPlace, findSpot, placeBuilding } from '../../src/sim/build';
import { ageYears, dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { economyTick, workerYield } from '../../src/sim/economy';
import { happinessTarget } from '../../src/sim/population';
import { pillage } from '../../src/sim/ruins';
import { newGame } from '../../src/sim/state';
import { ourStrength } from '../../src/sim/strength';
import { buildWall, wallCost } from '../../src/sim/territory';
import type { Building, BuildingType, GameState, Job } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const bourg = () => {
  const s = newGame(1);
  s.rank = 'bourg';
  s.res = { wood: 300, stone: 300, food: 300, gold: 1000, tools: 50, wool: 0, cloth: 50, beer: 50, iron: 0, bread: 50, ashlar: 300, hide: 0, fur: 0, paper: 0, spice: 0 };
  return s;
};
const put = (s: GameState, type: BuildingType): Building => {
  const p = findSpot(s, type)!;
  const b = placeBuilding(s, type, p.x, p.y)!;
  b.built = true;
  b.progress = BUILDINGS[type].workDays;
  return b;
};
const employ = (s: GameState, n: number, job: Job, b: Building) => {
  const free = s.villagers.filter((v) => v.job === null && v.role !== 'chief' && ageYears(v.birthDay, dayOf(s.tick)) >= 14);
  for (const v of free.slice(0, n)) Object.assign(v, { job, work: b.id, sick: false, happiness: 60 });
};
const day = (s: GameState) => { for (let i = 0; i < TICKS_PER_DAY; i++) economyTick(s); };

describe('the bourg’s workshops', () => {
  it('are for bourgs only', () => {
    const s = bourg();
    const p = findSpot(s, 'bakery')!;
    s.rank = 'village';
    expect(canPlace(s, 'bakery', p.x, p.y)).toEqual({ ok: false, reason: 'rank' });
  });
  it('the baker makes bread from food, half as much without a working mill', () => {
    const s = bourg();
    const b = put(s, 'bakery');
    expect(workerYield(s, 'baker', b)).toEqual({ bread: PROD.baker / 2, food: -PROD.baker / 2 });
    const m = put(s, 'mill');
    employ(s, 1, 'miller', m);
    expect(workerYield(s, 'baker', b)).toEqual({ bread: PROD.baker, food: -PROD.baker });
  });
  it('the stonecutter makes ashlar from two stones', () => {
    const s = bourg();
    const b = put(s, 'stonecutter');
    employ(s, 1, 'mason', b);
    s.res.stone = 100; s.res.ashlar = 0; // under the storage cap
    const before = { stone: s.res.stone, ashlar: s.res.ashlar };
    day(s);
    expect(s.res.ashlar - before.ashlar).toBeCloseTo(PROD.mason);
    expect(before.stone - s.res.stone).toBeCloseTo(PROD.mason * 2);
  });
  it('each guild hall (3 at most) makes the workshops yield more, not use more', () => {
    const s = bourg();
    const w = put(s, 'stonecutter');
    const base = workerYield(s, 'mason', w);
    put(s, 'guild');
    expect(workerYield(s, 'mason', w)).toEqual({ ashlar: base.ashlar! * (1 + GUILD.bonus), stone: base.stone });
    for (let i = 0; i < 3; i++) put(s, 'guild');
    expect(workerYield(s, 'mason', w).ashlar).toBeCloseTo(base.ashlar! * (1 + GUILD.bonus * GUILD.max));
    // fields are not workshops
    const f = put(s, 'field');
    const s2 = bourg(); const f2 = put(s2, 'field');
    expect(workerYield(s, 'farmer', f)).toEqual(workerYield(s2, 'farmer', f2));
  });
});

describe('the burghers want bread', () => {
  it('the burghers (stone houses) eat some bread a day; without it, gloom', () => {
    const s = bourg();
    for (const b of s.buildings) if (b.type === 'hut') b.type = 'townhouse';
    const n = s.villagers.length;
    day(s);
    expect(50 - s.res.bread).toBeCloseTo(NEEDS.bread * n);
    expect(s.today.breadless).toBeFalsy();
    const v = s.villagers[0];
    const fed = happinessTarget(v, s);
    s.res.bread = 0;
    day(s);
    expect(s.today.breadless).toBe(true);
    expect(happinessTarget(v, s)).toBe(fed - 2 * NEEDS.happy);
  });
  it('a village eats no bread', () => {
    const s = bourg(); s.rank = 'village';
    day(s);
    expect(s.res.bread).toBe(50);
  });
});

describe('stone church and stone wall', () => {
  it('the church cheers everyone, on top of the chapel', () => {
    const s = bourg();
    const v = s.villagers[0];
    const before = happinessTarget(v, s);
    put(s, 'church');
    expect(happinessTarget(v, s)).toBe(Math.min(100, before + HAPPY.church));
  });
  it('the wall goes all around the land, in ashlar, for a bourg', () => {
    const s = bourg();
    const c = wallCost(s);
    expect(c.ashlar).toBeGreaterThan(0);
    const strength = ourStrength(s);
    expect(buildWall(s).ok).toBe(true);
    expect(s.flags.wall).toBe(true);
    expect(s.res.ashlar).toBe(300 - c.ashlar);
    expect(ourStrength(s)).toBe(strength + 8);
    expect(buildWall(s)).toEqual({ ok: false, reason: 'already' });
    const v = bourg(); v.rank = 'village';
    expect(buildWall(v)).toEqual({ ok: false, reason: 'rank' });
  });
  it('raiders do not throw the wall down', () => {
    const s = bourg();
    buildWall(s);
    pillage(s, fixedRng([0.5]), 1);
    expect(s.flags.wall).toBe(true);
  });
});
