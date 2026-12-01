import { describe, expect, it } from 'vitest';
import { buildingInfo } from '../../src/ui/buildingInfo';
import { workerYield } from '../../src/sim/economy';
import { newGame } from '../../src/sim/state';
import type { Building, BuildingType, GameState } from '../../src/sim/types';

const add = (s: GameState, type: BuildingType, built = true): Building => {
  const b: Building = { id: s.nextId++, type, x: 0, y: 0, built, progress: 0 };
  s.buildings.push(b);
  return b;
};
const row = (s: GameState, b: Building, label: string) => buildingInfo(s, b).find(([k]) => k === label)?.[1];

describe('the numbers of a building at work', () => {
  it('a woodcutter: what one worker cuts a day, and what the whole hut cuts today', () => {
    const s = newGame(1), b = add(s, 'woodcutter');
    s.villagers.slice(4, 6).forEach((v) => { v.job = 'woodcutter'; v.work = b.id; v.happiness = 60; });
    const each = workerYield(s, 'woodcutter', b).wood!;
    expect(row(s, b, 'Par travailleur et par jour')).toBe(`+${String(Math.round(each * 10) / 10).replace('.', ',')} bois`);
    expect(row(s, b, 'Ce bâtiment, par jour')).toBe(`+${String(Math.round(2 * each * 10) / 10).replace('.', ',')} bois`);
  });
  it('a weaver: what it makes and what it uses', () => {
    const s = newGame(1), b = add(s, 'weaver');
    expect(row(s, b, 'Par travailleur et par jour')).toBe('+1 drap · −2 laine');
    expect(row(s, b, 'Ce bâtiment, par jour')).toBe('rien (personne n’y travaille)');
  });
  it('a home: its beds and its people; a store: its room; a chapel: its cheer', () => {
    const s = newGame(1);
    const hut = s.buildings.find((b) => b.type === 'hut')!;
    expect(row(s, hut, 'Lits')).toBe('4 / 4 · Paysans');
    expect(row(s, add(s, 'storehouse'), 'Réserves')).toBe('+200 de place');
    expect(row(s, add(s, 'chapel'), 'Effet')).toBe('+10 de bonheur pour tous');
  });
  it('nothing for a site', () => {
    const s = newGame(1);
    expect(buildingInfo(s, add(s, 'woodcutter', false))).toEqual([]);
  });
});
