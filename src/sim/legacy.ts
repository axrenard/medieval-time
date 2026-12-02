import { ADULT_AGE } from './jobs';
import { ageYears, dayOf, seasonOf } from './calendar';
import type { GameState } from './types';

/**
 * What the story leaves behind: the lasting marks of choices made in events (a bell, a relic, a school, a reputation...).
 * Each one keeps changing the game after its event, and the Village page lists them.
 */
export const LEGACY = {
  /** happiness for everyone, for good */
  mood: { bell: 2, relic: 2, glass: 2, reforms: 2 } as Record<string, number>,
  /** offers to settle: a merciful village draws more people, a harsh one or one that shut its door, fewer */
  reputation: { merciful: 1.25, harsh: 0.8, closed_door: 0.8, guild_monopoly: 0.85, greedy: 0.85 } as Record<string, number>,
  /** a relic: the sick recover sooner */
  relicRecover: 1.5,
  /** a married Aldric waits longer before stirring up a revolt */
  weddedRevoltDays: 4,
  /** a home finished while one was promised: everyone is pleased */
  promiseKept: 4,
};

/** The marks in the order the Village page lists them. */
export const LEGACY_FLAGS = ['bell', 'relic', 'glass', 'school', 'reforms', 'reconciled', 'aldric_wed', 'merciful', 'harsh', 'closed_door', 'promised_hut', 'guild_monopoly', 'greedy', 'garin_guard'] as const;

export const activeLegacy = (s: GameState) => LEGACY_FLAGS.filter((f) => s.flags[f]);

export const legacyMood = (s: GameState) => Object.entries(LEGACY.mood).reduce((n, [f, k]) => n + (s.flags[f] ? k : 0), 0);

/** The village's name in the valley: a factor on the offers to settle. */
export const reputation = (s: GameState) => Object.entries(LEGACY.reputation).reduce((n, [f, k]) => n * (s.flags[f] ? k : 1), 1);

/** Days of deep gloom before Aldric stirs up a revolt. */
export const revoltDays = (s: GameState) => 8 + (s.flags.aldric_wed ? LEGACY.weddedRevoltDays : 0);

/** Each spring, the friar's school teaches the children their letters. */
export function seasonalLegacy(s: GameState): void {
  const day = dayOf(s.tick);
  if (!s.flags.school || seasonOf(day) !== 0) return;
  for (const v of s.villagers) if (ageYears(v.birthDay, day) < ADULT_AGE && !v.traits.includes('lettered')) v.traits.push('lettered');
}

/** A home is finished: a promised hut is a promise kept. */
export function homeFinished(s: GameState): void {
  if (!s.flags.promised_hut) return;
  s.flags.promised_hut = false;
  s.events.scheduled = s.events.scheduled.filter((e) => e.id !== 'promised_hut_due');
  for (const v of s.villagers) v.happiness = Math.min(100, v.happiness + LEGACY.promiseKept);
  s.alerts.push({ key: 'alert.promiseKept', day: dayOf(s.tick) });
}
