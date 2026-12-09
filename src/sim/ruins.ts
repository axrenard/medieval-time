import { BUILDINGS } from '../content/buildings';
import { dayOf } from './calendar';
import { idx, OWNER_HAMLET } from './map';
import type { Rng } from './rng';
import { palisadeCost } from './territory';
import { gateOf } from './trail';
import { RESOURCES, type Building, type GameState, type Resource } from './types';
import { addEntry } from './chronicle';

const LOOT_SHARE = 0.3;

/** Raiders burn up to n buildings (never the council, the square, the story's marks nor the graves) and carry off three tenths of everything. */
export function pillage(s: GameState, rng: Rng, n: number): void {
  // raiders break through the palisade (not a stone wall): it must be raised again
  if (s.flags.palisade && !s.flags.wall) {
    s.flags.palisade = false;
    s.territoryRev++;
    const g = gateOf(s);
    if (g) { g.ruined = true; g.built = false; g.progress = 0; }
  }
  const day = dayOf(s.tick);
  const targets = s.buildings.filter((b) => b.built && b.type !== 'council' && b.type !== 'cemetery' && b.type !== 'gate' && !BUILDINGS[b.type].mark);
  for (let i = 0; i < n && targets.length; i++) {
    const b = targets.splice(Math.floor(rng.next() * targets.length), 1)[0];
    b.ruined = true;
    b.built = false;
    b.progress = 0;
    for (const v of s.villagers) { if (v.home === b.id) v.home = null; if (v.work === b.id) v.work = null; }
  }
  for (const r of RESOURCES) s.res[r] -= Math.floor(s.res[r] * LOOT_SHARE);
  s.alerts.push({ key: 'alert.pillage', day });
  addEntry(s, 'chronicle.pillage');
}

/** A fire in the bourg: n lived-in homes burn down (their people are homeless until it is rebuilt). */
export function burnHomes(s: GameState, rng: Rng, n: number): void {
  const lived = new Set(s.villagers.map((v) => v.home));
  const homes = s.buildings.filter((b) => (b.type === 'hut' || b.type === 'house') && b.built && lived.has(b.id));
  for (let i = 0; i < n && homes.length; i++) {
    const b = homes.splice(Math.floor(rng.next() * homes.length), 1)[0];
    b.ruined = true; b.built = false; b.progress = 0;
    for (const v of s.villagers) if (v.home === b.id) v.home = null;
  }
  s.alerts.push({ key: 'alert.fire', day: dayOf(s.tick) });
}

/** What raising a ruin again costs: half of what it cost (the palisade's price follows the border). */
export function rebuildCost(s: GameState, b: Building): Partial<Record<Resource, number>> {
  const full: Partial<Record<Resource, number>> = b.type === 'gate' ? palisadeCost(s) : BUILDINGS[b.type].cost;
  return Object.fromEntries(Object.entries(full).map(([r, n]) => [r, Math.floor((n as number) / 2)]).filter(([, n]) => (n as number) > 0));
}

/** Paying half the cost turns a ruin back into a building site. */
export function rebuild(s: GameState, id: number): boolean {
  const b = s.buildings.find((x) => x.id === id);
  if (!b?.ruined) return false;
  const [w, h] = BUILDINGS[b.type].size;
  for (let ty = b.y; ty < b.y + h; ty++) for (let tx = b.x; tx < b.x + w; tx++) if (s.map.owner[idx(s.map, tx, ty)] !== OWNER_HAMLET) return false;
  const half = Object.entries(rebuildCost(s, b)) as [Resource, number][];
  if (half.some(([r, n]) => s.res[r] < n)) return false;
  for (const [r, n] of half) s.res[r] -= n;
  b.ruined = false;
  b.rebuilt = true; // only half was paid: abandoning it gives back that half
  return true;
}
