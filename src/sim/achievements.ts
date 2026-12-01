// Achievements: milestones read from a game's state. They are kept for the player (across games and slots), not in a save.
import { averageHappiness } from './population';
import { dayOf, yearOf } from './calendar';
import { villagesOf } from './domain';
import { byRole } from './people';
import { atLeast, type GameState } from './types';

const built = (s: GameState, type: string) => s.buildings.some((b) => b.type === type && b.built && !b.ruined);
const towns = (s: GameState) => s.kingdom?.towns.filter((t) => t.kind !== 'capital') ?? [];

/** In the order the list shows them: progression, people, building, economy, domain, war. */
export const ACHIEVEMENTS: { id: string; test: (s: GameState) => boolean }[] = [
  { id: 'first_winter', test: (s) => !!s.flags.firstWinter },
  { id: 'village', test: (s) => atLeast(s.rank, 'village') },
  { id: 'bourg', test: (s) => atLeast(s.rank, 'bourg') },
  { id: 'city', test: (s) => atLeast(s.rank, 'city') },
  { id: 'kingdom', test: (s) => s.rank === 'kingdom' },
  { id: 'pop50', test: (s) => s.villagers.length >= 50 },
  { id: 'pop100', test: (s) => s.villagers.length >= 100 },
  { id: 'pop150', test: (s) => s.villagers.length >= 150 },
  { id: 'joyful', test: (s) => s.villagers.length >= 30 && averageHappiness(s) >= 80 },
  { id: 'elder', test: (s) => !!byRole(s, 'elder') && yearOf(dayOf(s.tick)) >= 10 },
  { id: 'church', test: (s) => built(s, 'church') },
  { id: 'wall', test: (s) => !!s.flags.wall },
  { id: 'keep', test: (s) => built(s, 'keep') },
  { id: 'rich', test: (s) => s.res.gold >= 1000 },
  { id: 'market', test: (s) => (s.market?.sales ?? 0) > 0 },
  { id: 'spices', test: (s) => s.res.spice >= 10 },
  { id: 'notables', test: (s) => built(s, 'manor') },
  { id: 'union', test: (s) => s.neighbors.some((n) => n.absorbed === 'union') },
  { id: 'conquest', test: (s) => s.neighbors.some((n) => n.absorbed === 'conquest') },
  { id: 'founder', test: (s) => villagesOf(s).some((v) => v.origin === 'founded') },
  { id: 'domain', test: (s) => villagesOf(s).length >= 6 },
  { id: 'captain', test: (s) => !!byRole(s, 'captain') },
  { id: 'tribute', test: (s) => towns(s).some((t) => t.status !== 'free') },
  { id: 'overlord', test: (s) => towns(s).length > 0 && towns(s).every((t) => t.status === 'dominated') },
];

/** The achievements this game has earned that were not yet won. */
export const newlyEarned = (s: GameState, won: Record<string, unknown>) => ACHIEVEMENTS.filter((a) => !won[a.id] && a.test(s)).map((a) => a.id);
