import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { ARMY, soldiers } from '../../src/sim/army';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { resolve, trigger } from '../../src/sim/events';
import { ensureKingdom, TOWNS, townOf } from '../../src/sim/kingdom';
import { createRng } from '../../src/sim/rng';
import { makeVillager, newGame } from '../../src/sim/state';
import { campaignForce, dailyWar, enemyForce, kingdomGoal, marching, seasonalWar, startCampaign, WAR } from '../../src/sim/war';
import { ourStrength } from '../../src/sim/strength';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const town = (arsenal = true): GameState => {
  const s = newGame(3);
  for (const n of s.neighbors) n.absorbed = 'union';
  s.rank = 'city';
  Object.assign(s.res, { gold: 2000, wood: 500, ashlar: 500, iron: 100, tools: 100, food: 500 });
  ensureKingdom(s);
  if (arsenal) { const p = findSpot(s, 'arsenal', true)!; placeBuilding(s, 'arsenal', p.x, p.y)!.built = true; }
  for (let i = 0; i < 4; i++) s.villagers.push({ ...makeVillager(s, createRng(i), { ageYears: 25 }), job: 'soldier' });
  s.tick = 40 * TICKS_PER_DAY;
  return s;
};
const WIN = fixedRng([0.99, 0]), LOSE = fixedRng([0, 0.99]);
const close = (s: GameState) => { s.events.pending = null; };

describe('a campaign', () => {
  it('needs the arsenal and two soldiers; the soldiers march, the king frowns', () => {
    expect(startCampaign(town(false), 'port')).toEqual({ ok: false, reason: 'arsenal' });
    const s = town();
    const before = s.lord.relation;
    expect(startCampaign(s, 'port').ok).toBe(true);
    expect(s.villagers.some((v) => v.job === 'soldier')).toBe(false);
    expect(s.away.filter((v) => v.campaign)).toHaveLength(4);
    expect(s.lord.relation).toBe(before + WAR.kingAnger.town);
    expect(s.events.pending?.id).toBe('campaign_prepare');
    expect(s.kingdom!.campaign).toMatchObject({ town: 'port', stage: 'march', arrive: 40 + TOWNS.port.roadDays });
    expect(startCampaign(s, 'mine')).toEqual({ ok: false, reason: 'busy' });
    expect(campaignForce(s)).toBe(4 * (ARMY.soldier + ARMY.arms));
  });
  it('the capital is helped by the towns still free', () => {
    const s = town();
    const k = s.kingdom!;
    const others = k.towns.filter((t) => t.kind !== 'capital');
    expect(enemyForce(s, 'capital')).toBe(townOf(s, 'capital').strength + others.reduce((n, t) => n + t.strength / 2, 0));
    for (const t of others) t.status = 'dominated';
    expect(enemyForce(s, 'capital')).toBe(townOf(s, 'capital').strength);
  });
  it('won: the town pays tribute; beaten again, it is dominated', () => {
    const s = town();
    townOf(s, 'mine').strength = 1;
    startCampaign(s, 'mine');
    resolve(s, WIN, EVENTS, 'engines'); close(s);
    s.tick = (40 + TOWNS.mine.roadDays) * TICKS_PER_DAY;
    dailyWar(s);
    expect(s.events.pending?.id).toBe('campaign_battle');
    resolve(s, WIN, EVENTS, 'charge');
    expect(s.events.pending?.outcome).toBe('then');
    close(s);
    expect(s.events.scheduled.some((e) => e.id === 'campaign_siege')).toBe(true);
    s.events.scheduled = [];
    trigger(s, 'campaign_siege');
    resolve(s, fixedRng([0.9]), EVENTS, 'assault'); close(s);
    expect(townOf(s, 'mine').status).toBe('tribute');
    expect(s.villagers.filter((v) => v.job === 'soldier')).toHaveLength(4);
    startCampaign(s, 'mine'); close(s);
    trigger(s, 'campaign_battle'); resolve(s, WIN, EVENTS, 'hold'); close(s);
    s.events.scheduled = [];
    trigger(s, 'campaign_siege'); resolve(s, fixedRng([0.9]), EVENTS, 'negotiate'); close(s);
    expect(townOf(s, 'mine').status).toBe('tribute');
    startCampaign(s, 'mine'); close(s);
    trigger(s, 'campaign_battle'); resolve(s, WIN, EVENTS, 'charge'); close(s);
    s.events.scheduled = [];
    trigger(s, 'campaign_siege'); resolve(s, fixedRng([0.9]), EVENTS, 'starve'); close(s);
    expect(townOf(s, 'mine').status).toBe('dominated');
    expect(startCampaign(s, 'mine')).toEqual({ ok: false, reason: 'dominated' });
  });
  it('lost: a third fall, and the town may come to our walls', () => {
    const s = town();
    townOf(s, 'fort').strength = 999;
    startCampaign(s, 'fort'); close(s);
    trigger(s, 'campaign_battle');
    resolve(s, fixedRng([0, 0.99, 0, 0.9, 0.9, 0.9, 0]), EVENTS, 'charge');
    expect(s.events.pending?.outcome).toBe('else');
    close(s);
    expect(s.kingdom!.campaign).toBeUndefined();
    expect(s.villagers.filter((v) => v.job === 'soldier')).toHaveLength(3);
    expect(s.kingdom!.besieger).toBe('fort');
    expect(s.events.scheduled.some((e) => e.id === 'town_siege')).toBe(true);
    s.events.scheduled = [];
    trigger(s, 'town_siege');
    const gold = s.res.gold;
    resolve(s, LOSE, EVENTS, 'hold');
    expect(s.events.pending?.outcome).toBe('else');
    expect(s.res.gold).toBeLessThanOrEqual(gold - WAR.strikeBack.ransom);
  });
  it('the capital taken: the chief is king', () => {
    const s = town();
    townOf(s, 'capital').strength = 1;
    for (const t of s.kingdom!.towns) if (t.kind !== 'capital') t.status = 'dominated';
    startCampaign(s, 'capital'); close(s);
    trigger(s, 'campaign_battle'); resolve(s, WIN, EVENTS, 'charge'); close(s);
    s.events.scheduled = [];
    trigger(s, 'campaign_siege'); resolve(s, fixedRng([0.9]), EVENTS, 'assault'); close(s);
    expect(s.rank).toBe('kingdom');
    expect(s.events.scheduled.some((e) => e.id === 'rank_kingdom') || s.events.pending?.id === 'rank_kingdom').toBe(true);
    expect(kingdomGoal(s).every((g) => g.done)).toBe(true);
  });
  it('tributes come in each season; two years of tribute make a town dominated', () => {
    const s = town();
    const port = townOf(s, 'port');
    port.status = 'tribute'; port.tributeSince = 40;
    const gold = s.res.gold;
    seasonalWar(s);
    expect(s.res.gold).toBe(gold + WAR.tribute.tribute);
    s.tick = (40 + WAR.tributeDays) * TICKS_PER_DAY;
    seasonalWar(s);
    expect(port.status).toBe('dominated');
  });
});

describe('the men sent to war (Axel, 02/12)', () => {
  const withGuards = () => {
    const s = town();
    for (let i = 0; i < 3; i++) s.villagers.push({ ...makeVillager(s, createRng(10 + i), { ageYears: 25 }), job: 'guard' });
    return s;
  };
  const armed = ARMY.soldier + ARMY.arms;
  it('as many soldiers and guards as chosen march; the others stay', () => {
    const s = withGuards();
    expect(campaignForce(s, { soldiers: 2, guards: 1 })).toBe(2 * armed + ARMY.guard);
    expect(startCampaign(s, 'port', { soldiers: 2, guards: 1 }).ok).toBe(true);
    expect(marching(s).map((v) => v.job).sort()).toEqual(['guard', 'soldier', 'soldier']);
    expect(soldiers(s)).toHaveLength(2);
    expect(s.villagers.filter((v) => v.job === 'guard')).toHaveLength(2);
    expect(campaignForce(s)).toBe(2 * armed + ARMY.guard);
  });
  it('those kept at home defend the town', () => {
    const all = withGuards(), half = withGuards();
    startCampaign(all, 'port', { soldiers: 4, guards: 3 });
    startCampaign(half, 'port', { soldiers: 2, guards: 0 });
    expect(ourStrength(half)).toBeGreaterThan(ourStrength(all) + 2 * armed);
  });
  it('never fewer than two soldiers, never more men than there are', () => {
    const s = withGuards();
    expect(startCampaign(s, 'port', { soldiers: 1, guards: 3 })).toEqual({ ok: false, reason: 'soldiers' });
    expect(s.away).toHaveLength(0);
    expect(startCampaign(s, 'port', { soldiers: 9, guards: 9 }).ok).toBe(true);
    expect(marching(s)).toHaveLength(7);
  });
});
