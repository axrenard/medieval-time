import { REVOLT } from '../content/balance';
import { courtMood } from './court';
import { ADULT_AGE } from './jobs';
import { ageYears, dayOf, seasonOf } from './calendar';
import { byRole } from './people';
import type { GameState } from './types';
import { VOICE, voiceHigh, voiceLow } from './voices';

/**
 * What the story leaves behind: the lasting marks of choices made in events (a bell, a relic, a school, a reputation...).
 * Each one keeps changing the game after its event, and the Village page lists them.
 */
export const LEGACY = {
  /** happiness for everyone, for good */
  mood: { bell: 2, relic: 2, glass: 2, reforms: 2, banal: -2, spire: 2 } as Record<string, number>,
  /** the hero's statue standing: happiness for everyone */
  statue: 3,
  /** the hospice standing: the sick recover sooner */
  hospiceRecover: 1.5,
  /** offers to settle: a merciful village draws more people, a harsh one or one that shut its door, fewer */
  reputation: { merciful: 1.25, harsh: 0.8, closed_door: 0.8, guild_monopoly: 0.85, greedy: 0.85, brigand_king: 0.9 } as Record<string, number>,
  /** a relic: the sick recover sooner */
  relicRecover: 1.5,
  /** a married Aldric waits longer before stirring up a revolt */
  weddedRevoltDays: 4,
  /** a home finished while one was promised: everyone is pleased */
  promiseKept: 4,
};

const standing = (s: GameState, type: string) => s.buildings.some((b) => b.type === type && b.built && !b.ruined);

/** The marks in the order the Village page lists them. */
export const LEGACY_FLAGS = ['bell', 'relic', 'glass', 'school', 'reforms', 'reconciled', 'aldric_wed', 'merciful', 'harsh', 'closed_door', 'promised_hut', 'guild_monopoly', 'greedy', 'garin_guard', 'banal', 'spire', 'statue', 'hospice', 'brigand_king', 'thibaut_advisor', 'clerk', 'steel', 'hanse'] as const;

/** the buildings of the story that are marks too (shown while they stand) */
const BUILT_MARKS = ['statue', 'hospice'];
export const activeLegacy = (s: GameState) => LEGACY_FLAGS.filter((f) => (f === 'school' ? schoolOpen(s) : BUILT_MARKS.includes(f) ? standing(s, f) : s.flags[f]));

export const legacyMood = (s: GameState) => Object.entries(LEGACY.mood).reduce((n, [f, k]) => n + (s.flags[f] ? k : 0), 0) + (standing(s, 'statue') ? LEGACY.statue : 0)
  + (voiceLow(s, 'church') ? VOICE.gloom : 0) + courtMood(s);

/** The village's name in the valley: a factor on the offers to settle. */
export const reputation = (s: GameState) => Object.entries(LEGACY.reputation).reduce((n, [f, k]) => n * (s.flags[f] ? k : 1), 1) * (voiceHigh(s, 'commons') ? VOICE.newcomers : 1);

/** Days of deep gloom before Aldric stirs up a revolt. */
export const revoltDays = (s: GameState) => REVOLT.days + (s.flags.aldric_wed ? LEGACY.weddedRevoltDays : 0);

/** The friar's school is open: its house stands (or, in an older game, it was opened before it was a building) and Anselme is there. */
export const schoolOpen = (s: GameState) => !!byRole(s, 'friar') && (!!s.flags.school || s.buildings.some((b) => b.type === 'school' && b.built && !b.ruined));

/** Each spring, the friar's school teaches the children their letters. */
export function seasonalLegacy(s: GameState): void {
  const day = dayOf(s.tick);
  if (!schoolOpen(s) || seasonOf(day) !== 0) return;
  for (const v of s.villagers) if (ageYears(v.birthDay, day) < ADULT_AGE && !v.traits.includes('lettered')) v.traits.push('lettered');
}

/** Each season, the rents come in and the charges go out (never below an empty treasury); a face gone takes its own with them. */
export function seasonalRents(s: GameState): void {
  for (const [id, r] of Object.entries(s.rents ?? {})) {
    if (r.of && !byRole(s, r.of)) { delete s.rents![id]; continue; }
    s.res.gold = Math.max(0, s.res.gold + r.gold);
  }
}
/** What the rents and charges bring a season, all together. */
export const rentTotal = (s: GameState) => Object.values(s.rents ?? {}).reduce((n, r) => n + (r.of && !byRole(s, r.of) ? 0 : r.gold), 0);

/** A home is finished: a promised hut is a promise kept. */
export function homeFinished(s: GameState): void {
  if (!s.flags.promised_hut) return;
  s.flags.promised_hut = false;
  s.events.scheduled = s.events.scheduled.filter((e) => e.id !== 'promised_hut_due');
  for (const v of s.villagers) v.happiness = Math.min(100, v.happiness + LEGACY.promiseKept);
  s.alerts.push({ key: 'alert.promiseKept', day: dayOf(s.tick) });
}
