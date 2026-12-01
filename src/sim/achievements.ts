// Achievements: milestones read from a game's state (and from its record, s.stats, for those that look back over it).
// They are kept for the player (across games and slots), not in a save. The challenges lie off the usual road.
import { averageHappiness } from './population';
import { ageYears, dayOf, yearOf } from './calendar';
import { villagesOf } from './domain';
import { byRole } from './people';
import { atLeast, type GameState } from './types';

const built = (s: GameState, type: string) => s.buildings.filter((b) => b.type === type && b.built && !b.ruined).length;
const towns = (s: GameState) => s.kingdom?.towns.filter((t) => t.kind !== 'capital') ?? [];
const year = (s: GameState) => yearOf(dayOf(s.tick));

export type Achievement = { id: string; challenge?: boolean; test: (s: GameState) => boolean };

/** In the order the list shows them: the road, then the challenges. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_winter', test: (s) => !!s.flags.firstWinter },
  { id: 'village', test: (s) => atLeast(s.rank, 'village') },
  { id: 'bourg', test: (s) => atLeast(s.rank, 'bourg') },
  { id: 'city', test: (s) => atLeast(s.rank, 'city') },
  { id: 'kingdom', test: (s) => s.rank === 'kingdom' },
  { id: 'pop50', test: (s) => s.villagers.length >= 50 },
  { id: 'pop100', test: (s) => s.villagers.length >= 100 },
  { id: 'pop150', test: (s) => s.villagers.length >= 150 },
  { id: 'joyful', test: (s) => s.villagers.length >= 30 && averageHappiness(s) >= 80 },
  { id: 'elder', test: (s) => !!byRole(s, 'elder') && year(s) >= 10 },
  { id: 'hoe', test: (s) => s.villagers.filter((v) => v.job === 'farmer').length >= 30 },
  { id: 'pray', test: (s) => built(s, 'chapel') + built(s, 'church') >= 4 },
  { id: 'church', test: (s) => built(s, 'church') > 0 },
  { id: 'wall', test: (s) => !!s.flags.wall },
  { id: 'keep', test: (s) => built(s, 'keep') > 0 },
  { id: 'rich', test: (s) => s.res.gold >= 1000 },
  { id: 'market', test: (s) => (s.market?.sales ?? 0) > 0 },
  { id: 'spices', test: (s) => s.stats.spiceBought >= 100 },
  { id: 'notables', test: (s) => built(s, 'manor') > 0 },
  { id: 'union', test: (s) => s.neighbors.some((n) => n.absorbed === 'union') },
  { id: 'conquest', test: (s) => s.neighbors.some((n) => n.absorbed === 'conquest') },
  { id: 'founder', test: (s) => villagesOf(s).some((v) => v.origin === 'founded') },
  { id: 'domain', test: (s) => villagesOf(s).length >= 6 },
  { id: 'captain', test: (s) => !!byRole(s, 'captain') },
  { id: 'tribute', test: (s) => towns(s).some((t) => t.status !== 'free') },
  { id: 'overlord', test: (s) => towns(s).length > 0 && towns(s).every((t) => t.status === 'dominated') },
  // ---- the challenges
  { id: 'domination', challenge: true, test: (s) => s.rank === 'kingdom' && s.neighbors.length > 0 && s.neighbors.every((n) => n.absorbed === 'conquest') && towns(s).every((t) => t.status === 'dominated') },
  { id: 'beatitude', challenge: true, test: (s) => s.rank === 'kingdom' && s.stats.clean && s.stats.minMood >= 50 },
  { id: 'no_revolt', challenge: true, test: (s) => s.rank === 'kingdom' && s.stats.clean && s.stats.revolts === 0 },
  { id: 'peace', challenge: true, test: (s) => atLeast(s.rank, 'bourg') && s.stats.clean && s.stats.raids === 0 },
  { id: 'no_hunger', challenge: true, test: (s) => atLeast(s.rank, 'city') && s.stats.clean && s.stats.hungryDays === 0 },
  { id: 'no_cold', challenge: true, test: (s) => year(s) >= 10 && s.stats.clean && s.stats.coldDeaths === 0 },
  { id: 'fast_city', challenge: true, test: (s) => atLeast(s.rank, 'city') && year(s) < 12 },
  { id: 'fast_king', challenge: true, test: (s) => s.rank === 'kingdom' && year(s) < 25 },
  { id: 'eternal_hamlet', challenge: true, test: (s) => s.rank === 'hamlet' && year(s) >= 10 },
  { id: 'dynasty', challenge: true, test: (s) => s.stats.successions >= 2 },
  { id: 'old_age', challenge: true, test: (s) => s.villagers.some((v) => ageYears(v.birthDay, dayOf(s.tick)) >= 80) },
  { id: 'croesus', challenge: true, test: (s) => s.res.gold >= 10000 },
  { id: 'favourite', challenge: true, test: (s) => s.rank !== 'kingdom' && s.lord.relation >= 90 },
  { id: 'lese_majesty', challenge: true, test: (s) => s.lord.relation <= -100 },
  { id: 'merchant', challenge: true, test: (s) => s.stats.caravans >= 20 },
  { id: 'patron', challenge: true, test: (s) => !!(s.flags.bell && s.flags.relic && s.flags.glass) },
];

/** The achievements this game has earned that were not yet won. */
export const newlyEarned = (s: GameState, won: Record<string, unknown>) => ACHIEVEMENTS.filter((a) => !won[a.id] && a.test(s)).map((a) => a.id);
