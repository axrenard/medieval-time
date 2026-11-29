import { ageYears, dayOf } from './calendar';
import type { GameState, Role, Villager } from './types';

export const chief = (s: GameState): Villager | null => s.villagers.find((v) => v.role === 'chief') ?? null;
export const byRole = (s: GameState, role: Role): Villager | null => s.villagers.find((v) => v.role === role) ?? null;
export const childrenOf = (s: GameState, id: number): Villager[] => s.villagers.filter((v) => v.parents.includes(id));

/** The chief's children, eldest first; at equal age an educated (lettered or courtly) one comes first. */
export function heirs(s: GameState): Villager[] {
  const c = chief(s);
  if (!c) return [];
  const day = dayOf(s.tick);
  const bonus = (v: Villager) => (v.traits.includes('lettered') || v.traits.includes('courtly') ? 1 : 0);
  return childrenOf(s, c.id).sort((a, b) => ageYears(b.birthDay, day) - ageYears(a.birthDay, day) || bonus(b) - bonus(a) || a.birthDay - b.birthDay);
}

export function isFamily(s: GameState, v: Villager): boolean {
  const c = chief(s);
  return !!c && (v.id === c.id || v.id === c.spouse || v.parents.includes(c.id));
}
