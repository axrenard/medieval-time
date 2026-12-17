import { describe, expect, it } from 'vitest';
import { armsValid, CHARGES, cleanArms, FIELDS, fixTincture, ORDINARIES, randomArms, TINCTURES, type Arms } from '../../src/content/arms';
import { fr } from '../../src/i18n/fr';
import { armsSvgString } from '../../src/content/armsSvg';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { addAlliance, recordReign } from '../../src/sim/lineage';
import { chief, crown } from '../../src/sim/people';
import { createRng } from '../../src/sim/rng';
import { deserialize, serialize } from '../../src/sim/save';
import { makeVillager, newGame } from '../../src/sim/state';

const base: Arms = { field: 'plain', tinctures: ['gueules', 'or'], ordinary: 'none', ordinaryTincture: 'or', charge: 'none', chargeTincture: 'or', motto: '' };

describe('arms', () => {
  it('follows the rule of tincture', () => {
    expect(armsValid({ ...base, ordinary: 'cross', ordinaryTincture: 'or' })).toBe(true);
    expect(armsValid({ ...base, ordinary: 'cross', ordinaryTincture: 'azur' })).toBe(false); // colour on colour
    expect(armsValid({ ...base, tinctures: ['argent', 'or'], charge: 'lion', chargeTincture: 'or' })).toBe(false); // metal on metal
    // a charge on an ordinary goes against the ordinary
    expect(armsValid({ ...base, ordinary: 'fess', ordinaryTincture: 'or', charge: 'star', chargeTincture: 'azur' })).toBe(true);
    expect(armsValid({ ...base, ordinary: 'fess', ordinaryTincture: 'or', charge: 'star', chargeTincture: 'argent' })).toBe(false);
    // a parted field: the piece only has to differ from both halves
    expect(armsValid({ ...base, field: 'party', tinctures: ['gueules', 'or'], ordinary: 'pale', ordinaryTincture: 'azur' })).toBe(true);
    expect(armsValid({ ...base, field: 'party', tinctures: ['gueules', 'gueules'] })).toBe(false);
  });
  it('fixes a broken tincture', () => {
    const a = fixTincture({ ...base, ordinary: 'bend', ordinaryTincture: 'sable', charge: 'key', chargeTincture: 'or' });
    expect(armsValid(a)).toBe(true);
  });
  it('random arms are always valid and draw', () => {
    const rng = createRng(7);
    for (let i = 0; i < 500; i++) {
      const a = randomArms(rng);
      expect(armsValid(a)).toBe(true);
      expect(armsSvgString(a, { size: 40, rank: 'kingdom', cadet: true, quarter: base })).toMatch(/^<svg[^]*<\/svg>$/);
    }
  });
  it('refuses arms that are not well formed', () => {
    expect(cleanArms({ ...base, tinctures: ['"><x', 'or'] })).toBeNull();
    expect(cleanArms({ ...base, charge: 'dragon' })).toBeNull();
    expect(cleanArms({ ...base, motto: 'x'.repeat(80) })?.motto).toHaveLength(40);
  });
});

describe('arms texts', () => {
  it('names every part and epithet', () => {
    const keys = [...TINCTURES.map((x) => `arms.tincture.${x}`), ...FIELDS.map((x) => `arms.field.${x}`), ...ORDINARIES.map((x) => `arms.ordinary.${x}`), ...CHARGES.map((x) => `arms.charge.${x}`),
      ...['builder', 'conqueror', 'pious', 'brief', 'old', 'wise'].flatMap((e) => [`lineage.epithet.${e}.f`, `lineage.epithet.${e}.m`])];
    expect(keys.filter((k) => fr[k] === undefined)).toEqual([]);
  });
});

describe('lineage', () => {
  it('records the founder, then each crowning with an epithet', () => {
    const s = newGame(3, { house: 'Maison test' });
    expect(s.house).toBe('Maison test');
    expect(armsValid(s.arms!)).toBe(true);
    const founder = chief(s)!;
    expect(s.lineage).toHaveLength(1);
    expect(s.lineage![0]).toMatchObject({ id: founder.id, name: founder.name, from: 0 });
    const heir = s.villagers.find((v) => v.parents.includes(founder.id))!;
    s.tick += 3 * DAYS_PER_YEAR * TICKS_PER_DAY;
    crown(s, heir);
    expect(s.lineage).toHaveLength(2);
    expect(s.lineage![0].to).toBe(3 * DAYS_PER_YEAR);
    expect(s.lineage![0].epithet).toBe('wise');
    expect(s.lineage![1].cadet).toBeUndefined();
    // a stranger to the line within the year: a brief reign, and a cadet after it
    const other = makeVillager(s, createRng(1), { ageYears: 30 });
    s.villagers.push(other);
    s.tick += 10 * TICKS_PER_DAY;
    crown(s, other);
    expect(s.lineage![1].epithet).toBe('brief');
    expect(s.lineage![2].cadet).toBe(true);
  });
  it('marks a regency, a builder, and an alliance', () => {
    const s = newGame(4);
    for (let i = 0; i < 12; i++) s.buildings.push({ id: 1000 + i, type: 'hut', x: 0, y: 0, built: true, progress: 0 });
    s.tick += 2 * DAYS_PER_YEAR * TICKS_PER_DAY;
    const regent = s.villagers.find((v) => v.role === 'elder')!;
    crown(s, regent, 'chronicle.regency');
    expect(s.lineage![0].epithet).toBe('builder');
    expect(s.lineage![1].regent).toBe(true);
    addAlliance(s, 'Maison voisine', base);
    expect(s.lineage![1].allies).toEqual([{ house: 'Maison voisine', arms: base }]);
    recordReign(s, regent);
    expect(s.lineage).toHaveLength(3);
  });
  it('gives an old save arms, a house and its chief', () => {
    const s = newGame(9);
    const old = JSON.parse(serialize(s));
    delete old.arms; delete old.house; delete old.lineage;
    const g = deserialize(JSON.stringify(old));
    expect(armsValid(g.arms!)).toBe(true);
    expect(g.arms).toEqual(s.arms); // from the seed: the same each time
    expect(g.house).toBe(g.hamletName);
    expect(g.lineage).toHaveLength(1);
    expect(g.lineage![0].id).toBe(chief(g)!.id);
    // broken arms are replaced, not trusted
    old.arms = { field: 'plain', tinctures: ['<script>', 'or'] };
    expect(armsValid(deserialize(JSON.stringify(old)).arms!)).toBe(true);
  });
});
