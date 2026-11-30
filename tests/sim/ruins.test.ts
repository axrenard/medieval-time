import { describe, expect, it } from 'vitest';
import { demolish, progressConstruction } from '../../src/sim/build';
import { assignHomes } from '../../src/sim/housing';
import { pillage, rebuild } from '../../src/sim/ruins';
import { newGame } from '../../src/sim/state';
import { fixedRng } from '../helpers';

describe('pillage', () => {
  it('ruins buildings but never the council', () => {
    const s = newGame(1);
    pillage(s, fixedRng([0, 0.5, 0.9]), 2);
    const ruined = s.buildings.filter((b) => b.ruined && b.type !== 'relay'); // the old relay by the road is a ruin from the start
    expect(ruined).toHaveLength(2);
    expect(ruined.some((b) => b.type === 'council')).toBe(false);
    expect(ruined.every((b) => !b.built && b.progress === 0)).toBe(true);
    expect(s.chronicle.at(-1)?.key).toBe('chronicle.pillage');
  });
  it('carries off three tenths of the stocks', () => {
    const s = newGame(1);
    s.res = { wood: 100, stone: 10, food: 150, gold: 30, tools: 10, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 };
    pillage(s, fixedRng([0.5]), 1);
    expect(s.res).toEqual({ wood: 70, stone: 7, food: 105, gold: 21, tools: 7, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 });
  });
  it('leaves the people of a ruined hut without a roof', () => {
    const s = newGame(1);
    const hut = s.buildings.find((b) => b.type === 'hut')!;
    s.buildings.filter((b) => b !== hut && b.type !== 'council').forEach((b) => (b.ruined = false));
    hut.ruined = true; hut.built = false; hut.progress = 0;
    assignHomes(s);
    expect(s.villagers.some((v) => v.home === hut.id)).toBe(false);
  });
});

describe('rebuilding', () => {
  it('costs half and becomes a site the builders finish', () => {
    const s = newGame(1);
    const hut = s.buildings.find((b) => b.type === 'hut')!;
    hut.ruined = true; hut.built = false; hut.progress = 0;
    progressConstruction(s, 5);
    expect(hut.built).toBe(false);
    const wood = s.res.wood;
    expect(rebuild(s, hut.id)).toBe(true);
    expect(s.res.wood).toBe(wood - 10);
    progressConstruction(s, 3);
    expect(hut.built).toBe(true);
  });
  it('clears a ruin for nothing', () => {
    const s = newGame(1);
    const hut = s.buildings.find((b) => b.type === 'hut')!;
    hut.ruined = true; hut.built = false;
    const wood = s.res.wood;
    expect(demolish(s, hut.id)).toBe(true);
    expect(s.res.wood).toBe(wood);
  });
});
