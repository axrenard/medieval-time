import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../src/content/buildings';
import { fr } from '../../src/i18n/fr';
import { canPlace, findSpot, placeBuilding, progressConstruction } from '../../src/sim/build';
import { dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { idx, T } from '../../src/sim/map';
import { jobCapacity, setJobTarget, assignWorkers } from '../../src/sim/jobs';
import { occupancy } from '../../src/sim/grid';
import { seasonalPopulation } from '../../src/sim/population';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import { ourStrength } from '../../src/sim/strength';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const rich = (s: GameState) => { s.res = { wood: 999, stone: 999, food: 150, gold: 999, tools: 99, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 }; };

describe('fertile land', () => {
  it('turns grass into fertile land with a little work, and a field fits there', () => {
    const s = newGame(1);
    rich(s);
    const p = findSpot(s, 'fertilize')!;
    const site = placeBuilding(s, 'fertilize', p.x, p.y)!;
    const rev = s.terrainRev ?? 0;
    progressConstruction(s, BUILDINGS.fertilize.workDays);
    expect(s.buildings.includes(site)).toBe(false);
    for (let y = p.y; y < p.y + 3; y++) for (let x = p.x; x < p.x + 3; x++) expect(s.map.terrain[idx(s.map, x, y)]).toBe(T.fertile);
    expect(s.terrainRev).toBe(rev + 1);
    expect(canPlace(s, 'field', p.x, p.y)).toEqual({ ok: true });
  });
  it('lets three farmers work a field', () => {
    const s = newGame(1);
    s.buildings.push({ id: s.nextId++, type: 'field', x: 10, y: 10, built: true, progress: 1 });
    expect(jobCapacity(s, 'farmer')).toBe(3);
  });
});

describe('strength', () => {
  it('grows with guards in a watchtower', () => {
    const s = newGame(1);
    rich(s);
    const before = ourStrength(s);
    const p = findSpot(s, 'tower')!;
    placeBuilding(s, 'tower', p.x, p.y)!.built = true;
    expect(setJobTarget(s, 'guard', 2)).toBe(2);
    assignWorkers(s, occupancy(s));
    expect(ourStrength(s)).toBe(before + 4);
  });
  it('gives older saves no guards rather than breaking them', () => {
    const raw = JSON.parse(serialize(newGame(1)));
    delete raw.jobTargets.guard;
    expect(deserialize(JSON.stringify(raw)).jobTargets.guard).toBe(0);
  });
});

describe('newcomers', () => {
  const welcoming = () => {
    const s = newGame(1);
    rich(s);
    for (let i = 0; i < 2; i++) { const p = findSpot(s, 'hut')!; placeBuilding(s, 'hut', p.x, p.y)!.built = true; }
    s.res.food = 150;
    s.buildings.push({ id: s.nextId++, type: 'storehouse', x: 0, y: 0, built: true, progress: 5 });
    s.res.food = 300;
    for (const v of s.villagers) v.happiness = 70;
    s.tick = 8 * TICKS_PER_DAY;
    return s;
  };
  it('come to a hamlet with room, food and good spirits', () => {
    const s = welcoming();
    const n = s.villagers.length;
    seasonalPopulation(s, fixedRng([0.99, 0.5]));
    expect(s.villagers.length).toBeGreaterThan(n);
    expect(s.alerts.some((a) => a.key === 'alert.newcomers')).toBe(true);
  });
  it('come in greater numbers the happier the hamlet', () => {
    const arrivals = (mood: number) => {
      const s = welcoming();
      for (let i = 0; i < 3; i++) { const p = findSpot(s, 'hut')!; placeBuilding(s, 'hut', p.x, p.y)!.built = true; }
      s.res.food = 300;
      for (const v of s.villagers) v.happiness = mood;
      const n = s.villagers.length;
      seasonalPopulation(s, fixedRng([0.99]));
      return s.villagers.length - n;
    };
    expect(arrivals(60)).toBe(1);
    expect(arrivals(75)).toBe(3);
    expect(arrivals(95)).toBe(5);
  });
  it('stay away from a gloomy hamlet', () => {
    const s = welcoming();
    for (const v of s.villagers) v.happiness = 40;
    const n = s.villagers.length;
    seasonalPopulation(s, fixedRng([0.99, 0.5]));
    expect(s.villagers.length).toBe(n);
  });
});

describe('écus and icons', () => {
  const pictographic = /\p{Extended_Pictographic}/u;
  it('calls money écus, and the texts carry no emoji', () => {
    expect(fr['res.gold']).toBe('Écus');
    for (const [k, v] of Object.entries(fr)) {
      expect(/(d’or|l’or| en or)(?!\p{L})/u.test(v), `${k}: ${v}`).toBe(false);
      expect(pictographic.test(v), `${k}: ${v}`).toBe(false);
    }
  });
  it('draws no emoji in the interface code', () => {
    const files = import.meta.glob('../../src/ui/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(5);
    for (const [f, code] of Object.entries(files)) expect(pictographic.test(code), f).toBe(false);
  });
});
