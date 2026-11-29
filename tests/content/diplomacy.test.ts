import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { choiceAllowed, choicesOf, dismiss, resolve } from '../../src/sim/events';
import { setJobTarget } from '../../src/sim/jobs';
import { createRng } from '../../src/sim/rng';
import { newGame } from '../../src/sim/state';
import { step } from '../../src/sim/tick';
import type { BuildingType } from '../../src/sim/types';

const DIPLOMATIC = ['lord_envoy', 'lord_tax', 'lord_levy', 'lord_decree', 'land_offer', 'lord_punitive', 'border_dispute',
  'neighbor_raid', 'neighbor_fair', 'ally_call', 'wedding_offer', 'overlord_demand', 'liberation', 'levy_return'];

describe('diplomatic content', () => {
  it('has all the diplomatic events', () => {
    for (const id of DIPLOMATIC) expect(EVENTS.some((d) => d.id === id), id).toBe(true);
  });
  it('brings the envoy and the tax, and some diplomacy once a village (a hamlet only hears its lord)', { timeout: 60000 }, () => {
    let distinct = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = newGame(seed);
      s.rank = 'village';
      const rng = createRng(seed);
      const sites = (['field', 'woodcutter', 'hunter'] as BuildingType[]).map((t) => { const p = findSpot(s, t)!; return placeBuilding(s, t, p.x, p.y)!; });
      let staffed = false;
      const seen = new Set<string>();
      while (s.tick < 128 * TICKS_PER_DAY && !s.ended) {
        step(s);
        if (!staffed && sites.every((b) => b.built)) { for (const j of ['farmer', 'woodcutter', 'hunter'] as const) setJobTarget(s, j, 2); staffed = true; }
        const ev = s.events.pending;
        if (ev && ev.choice === null) {
          seen.add(ev.id);
          const def = EVENTS.find((d) => d.id === ev.id)!;
          const allowed = choicesOf(s, def).filter((c) => choiceAllowed(s, def, c));
          if (allowed.length) resolve(s, rng, EVENTS, rng.pick(allowed).id); else s.events.pending = null;
          dismiss(s);
        }
      }
      expect(seen.has('lord_envoy'), `seed ${seed}: envoy`).toBe(true);
      expect(seen.has('lord_tax'), `seed ${seed}: tax`).toBe(true);
      distinct += DIPLOMATIC.filter((id) => seen.has(id)).length;
    }
    expect(distinct / 20).toBeGreaterThanOrEqual(4);
  });
});

import { HAMLET_NAMES, VILLAGE_NAMES } from '../../src/content/names';

describe('place names', () => {
  it('never start with an article (texts say « de {name} »)', () => {
    for (const n of [...HAMLET_NAMES, ...VILLAGE_NAMES]) expect(/^(Le|La|Les|L’) /.test(n), n).toBe(false);
  });
});
