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

/** The tabs of the list, in their order. */
export const ACH_CATS = ['ranks', 'people', 'build', 'trade', 'power', 'challenge'] as const;
export type AchCat = (typeof ACH_CATS)[number];
export type Achievement = { id: string; cat: AchCat; test: (s: GameState) => boolean };

/** In the order the list shows them, within their category. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_winter', cat: 'ranks', test: (s) => !!s.flags.firstWinter },
  { id: 'village', cat: 'ranks', test: (s) => atLeast(s.rank, 'village') },
  { id: 'bourg', cat: 'ranks', test: (s) => atLeast(s.rank, 'bourg') },
  { id: 'city', cat: 'ranks', test: (s) => atLeast(s.rank, 'city') },
  { id: 'kingdom', cat: 'ranks', test: (s) => s.rank === 'kingdom' },
  { id: 'pop50', cat: 'people', test: (s) => s.villagers.length >= 50 },
  { id: 'pop100', cat: 'people', test: (s) => s.villagers.length >= 100 },
  { id: 'pop150', cat: 'people', test: (s) => s.villagers.length >= 150 },
  { id: 'joyful', cat: 'people', test: (s) => s.villagers.length >= 30 && averageHappiness(s) >= 80 },
  // Bertille takes Ermengarde's place (replaces « Ermengarde alive in the tenth year », now that the faces do not die by chance)
  { id: 'healer', cat: 'people', test: (s) => !byRole(s, 'elder') && !!s.flags.healer && !!byRole(s, 'healer') },
  { id: 'hoe', cat: 'people', test: (s) => s.villagers.filter((v) => v.job === 'farmer').length >= 30 },
  { id: 'pray', cat: 'build', test: (s) => built(s, 'chapel') + built(s, 'church') >= 4 },
  { id: 'church', cat: 'build', test: (s) => built(s, 'church') > 0 },
  { id: 'wall', cat: 'build', test: (s) => !!s.flags.wall },
  { id: 'keep', cat: 'build', test: (s) => built(s, 'keep') > 0 },
  { id: 'rich', cat: 'trade', test: (s) => s.res.gold >= 1000 },
  { id: 'market', cat: 'trade', test: (s) => (s.market?.sales ?? 0) > 0 },
  { id: 'spices', cat: 'trade', test: (s) => s.stats.spiceBought >= 100 },
  { id: 'notables', cat: 'build', test: (s) => built(s, 'manor') > 0 },
  { id: 'union', cat: 'power', test: (s) => s.neighbors.some((n) => n.absorbed === 'union') },
  { id: 'conquest', cat: 'power', test: (s) => s.neighbors.some((n) => n.absorbed === 'conquest') },
  { id: 'founder', cat: 'power', test: (s) => villagesOf(s).some((v) => v.origin === 'founded') },
  { id: 'domain', cat: 'power', test: (s) => villagesOf(s).length >= 6 },
  { id: 'captain', cat: 'power', test: (s) => !!byRole(s, 'captain') },
  { id: 'tribute', cat: 'power', test: (s) => towns(s).some((t) => t.status !== 'free') },
  { id: 'overlord', cat: 'power', test: (s) => towns(s).length > 0 && towns(s).every((t) => t.status === 'dominated') },
  // ---- the challenges
  { id: 'domination', cat: 'challenge', test: (s) => s.rank === 'kingdom' && s.neighbors.length > 0 && s.neighbors.every((n) => n.absorbed === 'conquest') && towns(s).every((t) => t.status === 'dominated') },
  { id: 'beatitude', cat: 'challenge', test: (s) => s.rank === 'kingdom' && s.stats.clean && s.stats.minMood >= 50 },
  { id: 'no_revolt', cat: 'challenge', test: (s) => s.rank === 'kingdom' && s.stats.clean && s.stats.revolts === 0 },
  { id: 'peace', cat: 'challenge', test: (s) => atLeast(s.rank, 'bourg') && s.stats.clean && s.stats.raids === 0 },
  { id: 'no_hunger', cat: 'challenge', test: (s) => atLeast(s.rank, 'city') && s.stats.clean && s.stats.hungryDays === 0 },
  { id: 'no_cold', cat: 'challenge', test: (s) => year(s) >= 10 && s.stats.clean && s.stats.coldDeaths === 0 },
  { id: 'fast_city', cat: 'challenge', test: (s) => atLeast(s.rank, 'city') && year(s) < 12 },
  { id: 'fast_king', cat: 'challenge', test: (s) => s.rank === 'kingdom' && year(s) < 25 },
  { id: 'eternal_hamlet', cat: 'challenge', test: (s) => s.rank === 'hamlet' && year(s) >= 10 },
  { id: 'dynasty', cat: 'challenge', test: (s) => s.stats.successions >= 2 },
  { id: 'old_age', cat: 'challenge', test: (s) => s.villagers.some((v) => ageYears(v.birthDay, dayOf(s.tick)) >= 80) },
  { id: 'croesus', cat: 'challenge', test: (s) => s.res.gold >= 10000 },
  { id: 'favourite', cat: 'challenge', test: (s) => s.rank !== 'kingdom' && s.lord.relation >= 90 },
  { id: 'lese_majesty', cat: 'challenge', test: (s) => s.lord.relation <= -100 },
  { id: 'merchant', cat: 'challenge', test: (s) => s.stats.caravans >= 20 },
  { id: 'patron', cat: 'challenge', test: (s) => !!(s.flags.bell && s.flags.relic && s.flags.glass) },
];

/** The achievements this game has earned that were not yet won. */
export const newlyEarned = (s: GameState, won: Record<string, unknown>) => ACHIEVEMENTS.filter((a) => !won[a.id] && a.test(s)).map((a) => a.id);
