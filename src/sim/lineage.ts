// The lineage: one entry per chief, opened at the founding and at each crowning, closed with an epithet drawn from the reign.
import type { Arms } from '../content/arms';
import { DAYS_PER_YEAR, dayOf } from './calendar';
import type { GameState, Villager } from './types';

export type Epithet = 'builder' | 'conqueror' | 'pious' | 'brief' | 'old' | 'wise';

/** What the realm had when a reign began, to measure the reign by. */
export interface ReignCounts { built: number; conquests: number; raids: number; pious: number }

export interface Reign {
  id: number; name: string; sex: 'f' | 'm';
  /** first and last day */
  from: number; to?: number;
  born: number;
  epithet?: Epithet;
  /** held the staff for a child */
  regent?: boolean;
  /** not the child of the chief before: bears a label on the arms */
  cadet?: boolean;
  /** the houses joined by a royal marriage during this reign */
  allies?: { house: string; arms: Arms }[];
  start: ReignCounts;
}

const PIOUS = new Set(['chapel', 'church', 'hospice']);
const MARKS = new Set(['cemetery', 'pillory', 'gallows', 'square']);

export function reignCounts(s: GameState): ReignCounts {
  const up = s.buildings.filter((b) => b.built && !b.ruined);
  return {
    built: up.filter((b) => !MARKS.has(b.type)).length,
    pious: up.filter((b) => PIOUS.has(b.type)).length,
    conquests: s.neighbors.filter((n) => n.absorbed === 'conquest').length + (s.kingdom?.towns.filter((t) => t.status !== 'free').length ?? 0),
    raids: s.stats?.raids ?? 0,
  };
}

/** The reign's epithet: short, warlike, a builder, pious, long-lived, or else wise. */
export function epithetOf(r: Reign, now: ReignCounts, end: number): Epithet {
  if (end - r.from < DAYS_PER_YEAR) return 'brief';
  if (now.conquests > r.start.conquests || now.raids - r.start.raids >= 3) return 'conqueror';
  if (now.built - r.start.built >= 12) return 'builder';
  if (now.pious - r.start.pious >= 2) return 'pious';
  if ((end - r.born) / DAYS_PER_YEAR >= 65) return 'old';
  return 'wise';
}

/** Closes the reign under way (if any) and opens one for v. Called at the founding and by crown(). */
export function recordReign(s: GameState, v: Villager, regent = false): void {
  const d = dayOf(s.tick), now = reignCounts(s);
  const list = (s.lineage ??= []);
  const last = list[list.length - 1];
  if (last && last.to === undefined) { last.to = d; last.epithet = epithetOf(last, now, d); }
  // the line goes through the chiefs who ruled in their own right, not the regents
  const line = [...list].reverse().find((r) => !r.regent);
  const r: Reign = { id: v.id, name: v.name, sex: v.sex, from: d, born: v.birthDay, start: now };
  if (regent) r.regent = true;
  else if (line && !v.parents.includes(line.id)) r.cadet = true;
  list.push(r);
}

/** A royal marriage: the allied house goes on the current reign. */
export function addAlliance(s: GameState, house: string, arms: Arms): void {
  const r = s.lineage?.[s.lineage.length - 1];
  if (r) (r.allies ??= []).push({ house, arms });
}

/** The reign under way. */
export const currentReign = (s: GameState): Reign | undefined => s.lineage?.[s.lineage.length - 1];
