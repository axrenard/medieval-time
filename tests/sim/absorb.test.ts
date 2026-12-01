import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '../../src/sim/calendar';
import { ABSORB, conquer, COOLDOWN, proposeUnion, seasonalDiplomacy, trade } from '../../src/sim/diplomacy';
import { eligible, neighborsFor } from '../../src/sim/events';
import { checkRank } from '../../src/sim/rank';
import { createRng } from '../../src/sim/rng';
import { newGame } from '../../src/sim/state';
import { hamletSize } from '../../src/sim/territory';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const village = (): GameState => {
  const s = newGame(1);
  s.rank = 'village';
  s.res.gold = 100; s.res.food = 100;
  return s;
};

describe('quicker quarrels', () => {
  it('raids every 16 days and claims every 32', () => {
    expect(COOLDOWN.raid).toBe(16);
    expect(COOLDOWN.claim).toBe(32);
  });
});

describe('absorbing a neighbour', () => {
  it('by union: a close ally joins the village, with its land and some families', () => {
    const s = village();
    const n = s.neighbors[0];
    expect(proposeUnion(s, n.id)).toEqual({ ok: false, reason: 'notAlly' });
    n.allied = true; n.relation = ABSORB.unionRelation - 10;
    expect(proposeUnion(s, n.id)).toEqual({ ok: false, reason: 'relation' });
    n.relation = ABSORB.unionRelation;
    const land = hamletSize(s), pop = s.villagers.length;
    expect(proposeUnion(s, n.id)).toEqual({ ok: true });
    expect(n.absorbed).toBe('union');
    expect(hamletSize(s)).toBeGreaterThan(land);
    expect(s.villagers.length).toBe(pop + ABSORB.unionFamilies);
  });
  it('by force: a won war takes the land and the treasure; a lost one costs lives and time', () => {
    const won = village();
    const n = won.neighbors[1];
    n.allied = true;
    expect(conquer(won, n.id, createRng(1))).toEqual({ ok: false, reason: 'ally' });
    n.allied = false;
    n.strength = 1;
    const gold = won.res.gold, land = hamletSize(won);
    expect(conquer(won, n.id, fixedRng([0.99, 0]))).toEqual({ ok: true, won: true });
    expect(n.absorbed).toBe('conquest');
    expect(won.res.gold).toBeGreaterThan(gold);
    expect(hamletSize(won)).toBeGreaterThan(land);

    const lost = village();
    const m = lost.neighbors[1];
    m.strength = 999;
    const pop = lost.villagers.length;
    expect(conquer(lost, m.id, fixedRng([0, 0.99]))).toEqual({ ok: true, won: false });
    expect(m.absorbed).toBeUndefined();
    expect(lost.villagers.length).toBeLessThan(pop);
    expect(conquer(lost, m.id, fixedRng([0.99, 0]))).toEqual({ ok: false, reason: 'cooldown' });
    // a season later, the war can start again (Axel, 01/12)
    lost.tick += (DAYS_PER_SEASON - 1) * TICKS_PER_DAY;
    expect(conquer(lost, m.id, fixedRng([0.99, 0]))).toEqual({ ok: false, reason: 'cooldown' });
    lost.tick += TICKS_PER_DAY;
    expect(conquer(lost, m.id, fixedRng([0.99, 0])).ok).toBe(true);
  });
  it('a conquered village pays a tribute each season; an absorbed one no longer trades, raids or quarrels', () => {
    const s = village();
    const n = s.neighbors[0];
    n.absorbed = 'conquest';
    n.relation = -60;
    const gold = s.res.gold, food = s.res.food;
    seasonalDiplomacy(s, createRng(1));
    expect(s.res.gold).toBe(gold + ABSORB.tribute.gold);
    expect(s.res.food).toBe(food + ABSORB.tribute.food);
    expect(trade(s, n.id, 'wood', 'buy')).toEqual({ ok: false, reason: 'absorbed' });
    expect(neighborsFor(s, 'hostile')).not.toContain(n);
    expect(neighborsFor(s, 'random')).not.toContain(n);
  });
});

describe('the rank of bourg', () => {
  it('comes once the three neighbours are absorbed, and the village’s life goes on', () => {
    const s = village();
    s.neighbors[0].absorbed = 'union';
    s.neighbors[1].absorbed = 'conquest';
    checkRank(s);
    expect(s.rank).toBe('village');
    s.neighbors[2].absorbed = 'union';
    checkRank(s);
    expect(s.rank).toBe('bourg');
    expect(s.events.pending?.id).toBe('rank_bourg');
    s.events.pending = null;
    s.tick = 200 * TICKS_PER_DAY;
    expect(eligible(s, EVENTS.find((d) => d.id === 'market_day')!)).toBe(true); // a village event, in summer of a bourg
  });
});

describe('an alliance', () => {
  it('keeps its friendship: an ally does not cool down by itself (the way to union)', () => {
    const s = village();
    const n = s.neighbors[0];
    n.temper = 'warlike'; n.allied = true; n.relation = 55;
    seasonalDiplomacy(s, createRng(2));
    expect(n.relation).toBe(55);
    n.allied = false;
    seasonalDiplomacy(s, createRng(2));
    expect(n.relation).toBeLessThan(55);
    expect(ABSORB.unionRelation).toBe(60);
  });
});
