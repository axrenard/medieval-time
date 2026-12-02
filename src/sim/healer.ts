// Ermengarde and Bertille (Axel, 02/12): the apprenticeship is surely offered in the second year; Ermengarde's last winter
// comes once she is 72, and Bertille, if she learnt from her, takes her place.
import { ageYears, dayOf, seasonOf } from './calendar';
import { trigger } from './events';
import { byRole } from './people';
import type { GameState } from './types';

export const HEALER_STORY = { apprenticeDay: 40, farewellAge: 72 };

const asked = (s: GameState, id: string) =>
  s.events.history[id] !== undefined || s.events.pending?.id === id || s.events.scheduled.some((e) => e.id === id);

/** Each day: the apprenticeship (second year), then Ermengarde's last winter. */
export function dailyHealer(s: GameState): void {
  const day = dayOf(s.tick), elder = byRole(s, 'elder');
  if (!elder) return;
  if (day >= HEALER_STORY.apprenticeDay && byRole(s, 'healer') && !s.flags.healer && !asked(s, 'elder_apprentice')) trigger(s, 'elder_apprentice');
  else if (seasonOf(day) === 3 && ageYears(elder.birthDay, day) >= HEALER_STORY.farewellAge && !asked(s, 'elder_farewell')) trigger(s, 'elder_farewell');
}
