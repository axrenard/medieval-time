import { dayOf } from './calendar';
import type { GameState, Role, Villager } from './types';
import { addEntry } from './chronicle';
import { recordReign } from './lineage';

export const chief = (s: GameState): Villager | null => s.villagers.find((v) => v.role === 'chief') ?? null;
export const byRole = (s: GameState, role: Role): Villager | null => s.villagers.find((v) => v.role === role) ?? null;
/** The village's wise woman: Ermengarde, or after her Bertille, if she was her apprentice. */
export const wiseWoman = (s: GameState): Villager | null =>
  byRole(s, 'elder') ?? (s.flags.healer && !s.flags.healer_hidden ? byRole(s, 'healer') : null); // hidden from the Church, she cures nobody
/** One of the story's faces (every role but the chief): chance neither kills them nor drives them away, only a story moment can (Axel, 02/12). */
export const isFace = (v: Villager): boolean => v.role !== null && v.role !== 'chief';
export const childrenOf = (s: GameState, id: number): Villager[] => s.villagers.filter((v) => v.parents.includes(id));

export function isFamily(s: GameState, v: Villager): boolean {
  const c = chief(s);
  return !!c && (v.id === c.id || v.id === c.spouse || v.parents.includes(c.id));
}

/** Makes v the chief: the former chief (if alive) steps back, v leaves their trade and their notable role. */
export function crown(s: GameState, v: Villager, chronicleKey = 'chronicle.succession'): void {
  const old = chief(s);
  if (old && old !== v) { old.role = old.formerRole ?? null; old.formerRole = undefined; } // a regent goes back to who they were
  if (v.role && v.role !== 'chief') v.formerRole = v.role;
  v.role = 'chief';
  v.job = null;
  v.work = null;
  v.workDist = 0;
  s.lateChief = null;
  recordReign(s, v, chronicleKey === 'chronicle.regency');
  addEntry(s, chronicleKey, { name: v.name });
}
