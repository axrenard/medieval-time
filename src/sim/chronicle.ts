import { dayOf, DAYS_PER_SEASON, seasonOf, yearOf } from './calendar';
import type { GameState } from './types';

export function addEntry(s: GameState, key: string, params?: Record<string, string | number>): void {
  s.chronicle.push({ day: dayOf(s.tick), key, params });
}

/** The hamlet is empty, or nobody can lead it: the chronicle closes and time stops. */
export function endChronicle(s: GameState): void {
  if (s.ended) return;
  s.ended = true;
  addEntry(s, 'chronicle.end', { hamlet: s.hamletName });
}

/** Called on each new day: the winter's toll, written when spring comes. */
export function seasonalChronicle(s: GameState): void {
  const day = dayOf(s.tick);
  if (day % DAYS_PER_SEASON !== 0) return;
  const season = seasonOf(day);
  if (season === 3) s.winterDeaths = { total: 0, cold: 0 };
  if (season === 0 && day > 0) {
    s.flags.firstWinter = true;
    const { total, cold } = s.winterDeaths;
    const year = yearOf(day) - 1;
    if (total) addEntry(s, 'chronicle.winter.deaths', { year, deaths: total, cold });
    else addEntry(s, 'chronicle.winter.none', { year });
  }
}

/** The whole chronicle as plain text, season by season (to copy and share). */
export function chronicleText(s: GameState, tr: (key: string, params?: Record<string, string | number>) => string): string {
  const lines = [tr('chronicle.title', { hamlet: s.hamletName })];
  let header = '';
  for (const e of s.chronicle) {
    const h = tr('chronicle.season', { season: tr(`season.${seasonOf(e.day)}`), year: yearOf(e.day) });
    if (h !== header) { lines.push('', h); header = h; }
    lines.push(`– ${tr(e.key, e.params)}`);
  }
  return lines.join('\n');
}
