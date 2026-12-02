// The town's army: soldiers trained at the barracks (worth twice a guard, armed with the town's iron, better with the
// arsenal), the men the villages give for a season, and the king's wars they are called to.
import { DAYS_PER_SEASON } from './calendar';
import { villagesOf } from './domain';
import { trigger } from './events';
import { byRole } from './people';
import type { GameState } from './types';

export const ARMY = {
  /** strength of a soldier, what the arsenal adds to each (its arms and its drill: the soldiers reformed), of one without iron, of a village man */
  soldier: 4, arms: 2, unarmed: 2, villageMan: 2,
  /** a guard marching with a campaign: half a soldier, never armed by the arsenal (Axel, 02/12) */
  guard: 2,
  /** Ysabeau's steel kept for the town (M7): each armed soldier is worth one more */
  steel: 1,
  /** iron a soldier wears out a day */
  iron: 0.05,
  /** the king's war: away two seasons, 1 in 6 do not come back, écus of booty each for the others, or écus per soldier asked */
  war: { days: 2 * DAYS_PER_SEASON, death: 1 / 6, booty: 10, fee: 30, minSoldiers: 2 },
};

export const soldiers = (s: GameState) => s.villagers.filter((v) => v.job === 'soldier');
export const hasArsenal = (s: GameState) => s.buildings.some((b) => b.type === 'arsenal' && b.built && !b.ruined);
/** The men the villages have given for this season. */
export const villageMen = (s: GameState) => villagesOf(s).reduce((n, v) => n + (v.requisition?.kind === 'soldiers' ? v.requisition.men : 0), 0);

/** What the soldiers and the village men add to the town's strength. */
export function armyStrength(s: GameState): number {
  const each = s.today.unarmed ? ARMY.unarmed : ARMY.soldier + (hasArsenal(s) ? ARMY.arms : 0) + (s.flags.steel ? ARMY.steel : 0);
  return soldiers(s).length * each + villageMen(s) * ARMY.villageMan;
}

/** The soldiers asked for the king's war: half of them, at least two. */
export const warAsked = (s: GameState) => Math.max(ARMY.war.minSoldiers, Math.ceil(soldiers(s).length / 2));
/** The soldiers away at the king's war. */
export const atWar = (s: GameState) => s.away.filter((v) => v.war);

/** Each day: the arsenal built, its captain comes (once). */
export function dailyArmy(s: GameState): void {
  const queued = s.events.pending?.id === 'captain_settles' || s.events.scheduled.some((e) => e.id === 'captain_settles');
  if (hasArsenal(s) && !byRole(s, 'captain') && s.events.history.captain_settles === undefined && !queued) trigger(s, 'captain_settles');
}
