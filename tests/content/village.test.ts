import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { VILLAGE_LIFE } from '../../src/content/eventsVillage';
import { VILLAGE_NOTABLES } from '../../src/content/names';
import { BUILDINGS } from '../../src/content/buildings';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { eligible, resolve, trigger } from '../../src/sim/events';
import { byRole } from '../../src/sim/people';
import { newGame } from '../../src/sim/state';
import { ourStrength } from '../../src/sim/strength';
import { fixedRng } from '../helpers';

describe('village life', () => {
  it('has a dozen events or more, all for villages only', () => {
    expect(VILLAGE_LIFE.length).toBeGreaterThanOrEqual(12);
    for (const d of VILLAGE_LIFE) {
      expect(d.when.some((c) => 'rank' in c && c.rank === 'village'), d.id).toBe(true);
      expect(EVENTS).toContain(d);
    }
  });
  it('never comes to a hamlet', () => {
    const s = newGame(1);
    s.tick = 200 * TICKS_PER_DAY;
    for (const d of VILLAGE_LIFE) expect(eligible(s, d), d.id).toBe(false);
  });
  it('brings the miller once a mill is built, under his own name', () => {
    const s = newGame(1);
    s.rank = 'village';
    s.res.tools = 20; s.res.wood = 200; s.res.stone = 200;
    const p = findSpot(s, 'mill')!;
    const mill = placeBuilding(s, 'mill', p.x, p.y)!;
    mill.built = true; mill.progress = BUILDINGS.mill.workDays;
    expect(eligible(s, EVENTS.find((d) => d.id === 'miller_settles')!)).toBe(true);
    trigger(s, 'miller_settles');
    resolve(s, fixedRng([0.5]), EVENTS, 'welcome');
    expect(byRole(s, 'miller')?.name).toBe(VILLAGE_NOTABLES.miller.name);
  });
  it('makes the village stronger with weapons from the forge', () => {
    const s = newGame(1);
    const before = ourStrength(s);
    s.flags.arms = true;
    expect(ourStrength(s)).toBe(before + 3);
  });
});

describe('the chapel bell', () => {
  const village = () => {
    const s = newGame(1);
    s.rank = 'village';
    s.tick = 40 * TICKS_PER_DAY;
    s.buildings.push({ id: 900, type: 'chapel', x: 0, y: 0, built: true, progress: 0 });
    return s;
  };
  const bell = VILLAGE_LIFE.find((e) => e.id === 'chapel_bell')!;
  it('rings only once the village has the iron to cast it (a mine at work)', () => {
    const s = village();
    s.res.iron = 7;
    expect(eligible(s, bell)).toBe(false);
    s.res.iron = 8;
    expect(eligible(s, bell)).toBe(true);
  });
  it('put off, it may come back two seasons later (it is not lost)', () => {
    const s = village();
    s.res.iron = 8;
    s.events.history.chapel_bell = 40; // « later », today
    expect(eligible(s, bell)).toBe(false);
    s.tick = (40 + 16) * TICKS_PER_DAY;
    expect(eligible(s, bell)).toBe(true);
    s.flags.bell = true; // cast: never again
    expect(eligible(s, bell)).toBe(false);
  });
});
