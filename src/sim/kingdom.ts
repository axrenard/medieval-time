// The kingdom beyond the map, from the rank of town: four towns summed up (a merchant port, a fortress by the frontier,
// a mining town, the capital), and the realm beyond the frontier. Drawn from the seed alone.
import { FOREIGN_NAMES, TOWN_NAMES } from '../content/names';
import { dayOf } from './calendar';
import { neighbourVillages } from './domain';
import { createRng } from './rng';
import { luck } from './strength';
import { atLeast, type GameState, type Kingdom, type Town, type TownKind } from './types';

export const TOWN_KINDS: TownKind[] = ['port', 'fort', 'mine', 'capital'];
/** Each town's might and riches (± a fifth from the seed), and the days a caravan takes to get there (by the river: with a port). */
export const TOWNS: Record<TownKind, { strength: number; wealth: number; roadDays: number; riverDays?: number }> = {
  port: { strength: 20, wealth: 160, roadDays: 6, riverDays: 4 },
  fort: { strength: 70, wealth: 60, roadDays: 8 },
  mine: { strength: 35, wealth: 140, roadDays: 6 },
  capital: { strength: 90, wealth: 250, roadDays: 5 },
};

export function foundKingdom(s: GameState): Kingdom {
  const rng = createRng((s.seed ^ 0x6b1d0a5) >>> 0);
  const vary = (n: number) => Math.round(n * luck(rng));
  const towns = TOWN_KINDS.map((kind): Town => ({
    kind, name: rng.pick([...TOWN_NAMES[kind]]), relation: kind === 'capital' ? 0 : rng.int(-10, 21),
    strength: vary(TOWNS[kind].strength), wealth: vary(TOWNS[kind].wealth), status: 'free', cooldowns: {},
  }));
  return { since: dayOf(s.tick), foreign: rng.pick(FOREIGN_NAMES), towns, villages: neighbourVillages(s), caravans: [] };
}

/** A town gets its kingdom (once): when the bourg becomes a town, or when an older town is loaded. */
export function ensureKingdom(s: GameState): void {
  if (!s.kingdom && atLeast(s.rank, 'city')) s.kingdom = foundKingdom(s);
  // a kingdom from before the villages of the domain
  if (s.kingdom) { s.kingdom.villages ??= neighbourVillages(s); s.kingdom.caravans ??= []; }
}

export const townOf = (s: GameState, kind: TownKind): Town => s.kingdom!.towns.find((t) => t.kind === kind)!;
/** The capital is the king's: it feels as he does. */
export const townRelation = (s: GameState, t: Town) => (t.kind === 'capital' ? s.lord.relation : t.relation);
