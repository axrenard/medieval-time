import type { Cond, EventDef } from '../content/eventTypes';
import { EVENTS } from '../content/events';
import { FESTIVALS } from '../content/festivals';
import { dayOf } from './calendar';
import type { ActionResult } from './diplomacy';
import { choiceAllowed, DEFAULT_COOLDOWN, holds, neighborsFor, resolve } from './events';
import type { Rng } from './rng';
import type { GameState } from './types';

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
  return { ok: true };
}
