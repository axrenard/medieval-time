// The hanse (Axel, 02/12, M5): the league of the merchant towns, Lambert's last dream. Joined in the open or in secret:
// no more royal tolls on the caravans, spices at their plain price, the port town an ally; dues each season; the king angry
// (or, in secret, one year in four, finding out). Two towns of the league appear on the map: one on an island at sea, one in the
// realm beyond the frontier; no trade with them yet (they are for the next part of the game).
import { FOREIGN_NAMES, HANSE_TOWNS } from '../content/names';
import { seasonOf, dayOf } from './calendar';
import type { ActionResult } from './diplomacy';
import { trigger } from './events';
import { ensureKingdom, townOf } from './kingdom';
import { byRole } from './people';
import { createRng, type Rng } from './rng';
import type { GameState } from './types';

export const HANSE = { dues: -100, caravan: 1.25, king: -25, found: { chance: 0.25 }, portRelation: 60, leaveMood: -20 };

export const inHanse = (s: GameState) => !!s.flags.hanse;

/** Into the league (the effect of Lambert's event): its dues, the port town a friend, its two far towns on the map. */
export function joinHanse(s: GameState, secret: boolean): void {
  s.flags.hanse = true;
  if (secret) s.flags.hanse_secret = true;
  (s.rents ??= {}).hanse = { gold: HANSE.dues };
  ensureKingdom(s);
  if (!s.kingdom) return;
  const rng = createRng((s.seed ^ 0x4a45e) >>> 0);
  s.kingdom.hanse ??= { island: rng.pick([...HANSE_TOWNS.island]), foreign: rng.pick([...HANSE_TOWNS.foreign]) };
  s.kingdom.hanse.realm ??= hanseRealm(s);
  const port = townOf(s, 'port');
  port.relation = Math.max(port.relation, HANSE.portRelation);
}

/** The kingdom by the sea where the league's coastal town stands: another than the one beyond the frontier. */
export function hanseRealm(s: GameState): string {
  const known = s.kingdom?.hanse?.realm;
  if (known) return known;
  const rng = createRng((s.seed ^ 0x5ea7) >>> 0);
  return rng.pick(FOREIGN_NAMES.filter((n) => n !== s.kingdom?.foreign));
}

/** Out of the league: no more dues, Lambert hurt (the towns once seen stay on the map). */
export function leaveHanse(s: GameState): ActionResult {
  if (!inHanse(s)) return { ok: false, reason: 'none' };
  s.flags.hanse = false;
  s.flags.hanse_secret = false;
  if (s.rents) delete s.rents.hanse;
  const lambert = byRole(s, 'merchant');
  if (lambert) lambert.happiness = Math.max(0, lambert.happiness + HANSE.leaveMood);
  return { ok: true };
}

/** Each spring, a secret membership may come out. */
export function seasonalHanse(s: GameState, rng: Rng): void {
  if (!s.flags.hanse_secret || seasonOf(dayOf(s.tick)) !== 0) return;
  if (rng.chance(HANSE.found.chance)) trigger(s, 'hanse_found');
}
