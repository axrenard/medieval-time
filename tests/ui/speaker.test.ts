import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/sim/rng';
import { makeVillager, newGame } from '../../src/sim/state';
import type { Role } from '../../src/sim/types';
import { speakerOf } from '../../src/ui/speaker';

const withPeople = () => {
  const s = newGame(1);
  const add = (name: string, role: Role | null) => { const v = { ...makeVillager(s, createRng(name.length), { ageYears: 40 }), name, role }; s.villagers.push(v); return v; };
  const mahaut = s.villagers.find((v) => v.role === 'carpenter')!; // the game's own Mahaut
  mahaut.name = 'Mahaut';
  return { s, mahaut, jean: add('Jean', null), jeanne: add('Jeanne', null) };
};

describe('who speaks in an event (Axel, 02/12)', () => {
  it('the villager named last before the words in « »', () => {
    const { s, mahaut, jeanne } = withPeople();
    expect(speakerOf(s, 'Mahaut contemple la rivière, les bras croisés : « Un pont de bois, c’est dix ans. »')).toBe(mahaut);
    expect(speakerOf(s, 'Mahaut regarde Jeanne, qui soupire : « Encore la pluie. »')).toBe(jeanne);
  });
  it('words opening the text: the first villager named after them', () => {
    const { s, mahaut } = withPeople();
    expect(speakerOf(s, '« Donnez-moi du bon bois sec. » Mahaut exagère, mais à peine.')).toBe(mahaut);
  });
  it('nobody: no words in « », no villager named, or only the chief', () => {
    const { s } = withPeople();
    expect(speakerOf(s, 'Mahaut contemple la rivière.')).toBeNull();
    expect(speakerOf(s, 'Un cavalier entre au hameau : « Place ! »')).toBeNull();
    const chief = s.villagers.find((v) => v.role === 'chief')!;
    expect(speakerOf(s, `${chief.name} se lève : « Assez. »`)).toBeNull();
  });
  it('a whole name only: Jean is not Jeanne', () => {
    const { s, jeanne } = withPeople();
    expect(speakerOf(s, 'Jeanne se plaint : « Trop de travail. »')).toBe(jeanne);
  });
});
