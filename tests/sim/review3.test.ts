import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { TICKS_PER_DAY, dayOf } from '../../src/sim/calendar';
import { claimLand, price, raid } from '../../src/sim/diplomacy';
import { dailyEvents, dismiss, resolve, trigger } from '../../src/sim/events';
import { idx, neighborOwner, OWNER_COMMON, OWNER_HAMLET } from '../../src/sim/map';
import { newGame } from '../../src/sim/state';
import { taxAmount } from '../../src/sim/strength';
import { gainLand, hamletSize } from '../../src/sim/territory';
import type { GameState, Temper } from '../../src/sim/types';
import { fixedRng } from '../helpers';

/** Gives neighbour 0 the commons that touch the hamlet, so that land can really pass between them. */
function neighbourAtTheGate(s: GameState) {
  const { map } = s;
  for (let y = 1; y < map.size - 1; y++)
    for (let x = 1; x < map.size - 1; x++) {
      const i = idx(map, x, y);
      if (map.owner[i] !== OWNER_COMMON) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => map.owner[idx(map, x + dx, y + dy)] === OWNER_HAMLET)) map.owner[i] = neighborOwner(0);
    }
}

describe('step 3 review fixes', () => {
  it('tells a lost defence as a defeat, even when worse follows', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.neighbors[0].strength = 500;
    trigger(s, 'neighbor_raid', null, 0);
    resolve(s, fixedRng([0, 0.99, 0, 0, 0, 0]), EVENTS, 'defend');
    expect(s.vassalOf).toBe(0);
    expect(s.events.pending?.outcome).toBe('else');
  });
  it('brings reprisals after a raid, even on a neighbour who liked us', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.neighbors[0].relation = 25;
    s.neighbors[0].strength = 1;
    raid(s, 0, fixedRng([0.99, 0]));
    s.events.lastRandomDay = 9999;
    s.tick = (dayOf(s.tick) + 16) * TICKS_PER_DAY + 6;
    dailyEvents(s, fixedRng([0.5]), EVENTS);
    expect(s.events.pending?.id).toBe('neighbor_raid');
  });
  it('gives land as a dowry', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    const before = hamletSize(s);
    trigger(s, 'wedding_offer', null, 0);
    resolve(s, fixedRng([0.5]), EVENTS, 'accept');
    expect(hamletSize(s)).toBeGreaterThan(before);
  });
  it('takes from a neighbour only its own land, when it lies at the gate', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    neighbourAtTheGate(s);
    const theirs = s.map.owner.filter((o) => o === neighborOwner(0)).length;
    const commons = s.map.owner.filter((o) => o === OWNER_COMMON).length;
    const got = gainLand(s, 15, 0);
    expect(got).toBe(15);
    expect(s.map.owner.filter((o) => o === neighborOwner(0)).length).toBe(theirs - 15);
    expect(s.map.owner.filter((o) => o === OWNER_COMMON).length).toBe(commons);
  });
  it('never sells cheaper than it buys back (no gold out of thin air)', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    const n = s.neighbors[0];
    for (const temper of ['greedy', 'pious', 'warlike', 'friendly', 'fair'] as Temper[])
      for (let r = -100; r <= 100; r += 10)
        for (const res of ['food', 'wood', 'stone'] as const) {
          n.temper = temper; n.relation = r;
          expect(price(s, n, res, 'buy'), `${temper} ${r} ${res}`).toBeGreaterThan(price(s, n, res, 'sell'));
        }
  });
  it('tells the hamlet’s own claim as its own, and a good bargain brings land', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    claimLand(s, 0);
    expect(s.events.pending?.id).toBe('border_claim');
    const before = hamletSize(s);
    resolve(s, fixedRng([0]), EVENTS, 'negotiate');
    expect(hamletSize(s)).toBeGreaterThan(before);
  });
  it('makes pleading lighten the tax, not cancel it', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.res.gold = 100;
    const due = taxAmount(s).gold;
    trigger(s, 'lord_tax');
    resolve(s, fixedRng([0]), EVENTS, 'plead');
    expect(s.events.pending?.outcome).toBe('then');
    expect(s.res.gold).toBe(100 - Math.floor(due / 2));
  });
  it('settles the lord’s anger when the hamlet submits', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.lord.relation = -100;
    s.res.gold = 100;
    trigger(s, 'lord_punitive');
    resolve(s, fixedRng([0.5]), EVENTS, 'submit');
    expect(s.lord.relation).toBe(-20);
    dismiss(s);
  });
});
