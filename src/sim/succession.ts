import { ageYears, dayOf } from './calendar';
import { dynamicChoices } from './events';
import { ADULT_AGE } from './jobs';
import { byRole } from './people';
import type { GameState, Role, Villager } from './types';

export type Candidate = { id: number; kind: 'heir' | 'notable' | 'adult' | 'regency' };

const NOTABLE_ORDER: Role[] = ['ambitious', 'carpenter', 'friar', 'elder'];

/** Who may take the late chief's place: adult heirs, then two notables, then a regency for a child heir. */
export function successionCandidates(s: GameState): Candidate[] {
  const day = dayOf(s.tick);
  const age = (v: Villager) => ageYears(v.birthDay, day);
  const educated = (v: Villager) => (v.traits.includes('lettered') || v.traits.includes('courtly') ? 1 : 0);
  const late = s.lateChief;
  const kids = s.villagers
    .filter((v) => late !== null && v.parents.includes(late))
    .sort((a, b) => age(b) - age(a) || educated(b) - educated(a) || a.birthDay - b.birthDay);
  const out: Candidate[] = kids.filter((v) => age(v) >= ADULT_AGE).map((v) => ({ id: v.id, kind: 'heir' }));
  const notables = NOTABLE_ORDER.map((r) => byRole(s, r)).filter((v): v is Villager => !!v && age(v) >= ADULT_AGE).slice(0, 2);
  out.push(...notables.map((v) => ({ id: v.id, kind: 'notable' as const })));
  const child = kids.find((v) => age(v) < ADULT_AGE);
  if (child && !out.some((c) => c.kind === 'heir')) out.push({ id: child.id, kind: 'regency' });
  if (out.length) return out;
  // No heir and no notable: the eldest adult, or else the eldest child under a regency of their own.
  const eldest = [...s.villagers].sort((a, b) => a.birthDay - b.birthDay)[0];
  if (!eldest) return [];
  return [{ id: eldest.id, kind: age(eldest) >= ADULT_AGE ? 'adult' : 'regency' }];
}

dynamicChoices.succession = (s) =>
  successionCandidates(s).map((c) =>
    c.kind === 'regency'
      ? { id: `regency:${c.id}`, effects: [{ regencyFor: c.id }] }
      : { id: `cand:${c.id}`, effects: [{ crownId: c.id }] });
