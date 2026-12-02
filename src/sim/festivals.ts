import type { Cond, EventDef } from '../content/eventTypes';
import { EVENTS } from '../content/events';
import { FESTIVALS } from '../content/festivals';
import { dayOf, DAYS_PER_YEAR, seasonOf } from './calendar';
import { dailyBalance } from './economy';
import type { ActionResult } from './diplomacy';
import { choiceAllowed, DEFAULT_COOLDOWN, holds, neighborsFor, resolve, trigger } from './events';
import type { Rng } from './rng';
import type { GameState } from './types';
import { VOICE, voiceHigh } from './voices';

/** The harvest feast: a mark for the player. Once a year, in autumn, as soon as the granaries hold 8 days of what the village eats (a season's worth: enough to face the winter). */
export const HARVEST_FEAST = { days: 8 };

export function dailyHarvestFeast(s: GameState): void {
  const day = dayOf(s.tick), last = s.events.history.harvest_feast;
  if (seasonOf(day) !== 2 || (last !== undefined && Math.floor(last / DAYS_PER_YEAR) === Math.floor(day / DAYS_PER_YEAR))) return;
  if (s.events.pending?.id === 'harvest_feast' || s.events.scheduled.some((e) => e.id === 'harvest_feast')) return;
  const eaten = dailyBalance(s).used.food;
  if (eaten > 0 && s.res.food >= HARVEST_FEAST.days * eaten) trigger(s, 'harvest_feast');
}

/** Days before it can be organised again (0: now). */
export function festivalWait(s: GameState, def: EventDef): number {
  const last = s.events.history[def.id];
  return last === undefined ? 0 : Math.max(0, last + (def.cooldown ?? DEFAULT_COOLDOWN) - dayOf(s.tick));
}

/** The first condition the hamlet does not meet (a chapel, the right season...), or null. */
export const festivalBlock = (s: GameState, def: EventDef): Cond | null => def.when.find((c) => !holds(s, c)) ?? null;

/** Plays the chosen variant at once: its window then shows what happened, and time waits for the player. */
export function organise(s: GameState, rng: Rng, id: string, choiceId: string): ActionResult {
  if (s.events.pending || s.ended) return { ok: false, reason: 'busy' };
  const def = FESTIVALS.find((f) => f.id === id);
  if (!def) return { ok: false, reason: 'unknown' };
  if (festivalBlock(s, def)) return { ok: false, reason: 'blocked' };
  if (festivalWait(s, def) > 0) return { ok: false, reason: 'cooldown' };
  const choice = def.choices.find((c) => c.id === choiceId);
  if (!choice || !choiceAllowed(s, def, choice)) return { ok: false, reason: 'cost' };
  // in a bourg every neighbour is joined to it: the guests come from one of the villages it absorbed
  const pool = def.neighbor ? (neighborsFor(s, def.neighbor).length ? neighborsFor(s, def.neighbor) : s.neighbors) : [];
  const neighbor = pool.length ? rng.pick(pool).id : null;
  s.events.pending = { id, subject: null, choice: null, outcome: null, neighbor };
  resolve(s, rng, EVENTS, choiceId);
  // a pious town: the mass and the procession cheer everyone a little more (M4)
  if ((id === 'mass' || id === 'rogations') && voiceHigh(s, 'church')) for (const v of s.villagers) v.happiness = Math.min(100, v.happiness + VOICE.festival);
  return { ok: true };
}
