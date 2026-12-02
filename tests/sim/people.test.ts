import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, dayOf } from '../../src/sim/calendar';
import { workforce } from '../../src/sim/jobs';
import { byRole, chief, childrenOf } from '../../src/sim/people';
import { dailyPopulation, killVillager } from '../../src/sim/population';
import { newGame } from '../../src/sim/state';
import { fixedRng } from '../helpers';

describe('founding people', () => {
  const s = newGame(1, { chiefName: 'Bertrand', chiefSex: 'm' });
  const council = s.buildings.find((b) => b.type === 'council')!;

  it('has 12 inhabitants and exactly one chief', () => {
    expect(s.villagers).toHaveLength(12);
    expect(s.villagers.filter((v) => v.role === 'chief')).toHaveLength(1);
    expect(chief(s)!.name).toBe('Bertrand');
  });
  it('has the four notables with their names', () => {
    expect(byRole(s, 'elder')!.name).toBe('Ermengarde');
    expect(byRole(s, 'ambitious')!.name).toBe('Aldric');
    expect(byRole(s, 'carpenter')!.name).toBe('Mahaut');
    expect(byRole(s, 'friar')!.name).toBe('Anselme');
  });
  it('houses the chief’s family together, in a hut of its own (nobody lives at the town hall)', () => {
    const c = chief(s)!;
    const spouse = s.villagers.find((v) => v.id === c.spouse)!;
    expect(spouse.spouse).toBe(c.id);
    const kids = childrenOf(s, c.id);
    expect(kids).toHaveLength(2);
    expect(kids.every((k) => k.parents.includes(c.id) && k.home === c.home)).toBe(true);
    expect(spouse.home).toBe(c.home);
    expect(s.buildings.find((b) => b.id === c.home)!.type).toBe('hut');
    expect(s.villagers.filter((v) => v.home === c.home)).toHaveLength(4);
    expect(s.villagers.some((v) => v.home === council.id)).toBe(false);
  });
  it('never puts the chief to work', () => {
    expect(workforce(s).some((v) => v.role === 'chief')).toBe(false);
    expect(workforce(s)).toHaveLength(7);
  });
});

describe('deaths that matter', () => {
  it('flags the chief’s death and chronicles a notable’s', () => {
    const s = newGame(1);
    chief(s)!.birthDay = dayOf(s.tick) - 90 * DAYS_PER_YEAR;
    dailyPopulation(s, fixedRng([0]));
    expect(chief(s)).toBeNull();
    expect(s.flags.chiefDied).toBe(true);
    expect(s.chronicle.some((e) => e.key === 'chronicle.death.chief')).toBe(true);
    // a face does not die of old age (Axel, 02/12); when the story takes one, the chronicle tells it
    const elder = byRole(s, 'elder')!;
    expect(elder).not.toBeNull();
    killVillager(s, elder, 'age');
    expect(s.chronicle.some((e) => e.key === 'chronicle.death.elder')).toBe(true);
  });
});
