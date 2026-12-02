// Phase C of the faces' arcs (Axel, 02/12): the hanse (M5) and the three voices of the bourg, its votes and its mayor (M4).
import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { sendCaravan } from '../../src/sim/caravans';
import { workerYield } from '../../src/sim/economy';
import { resolve, trigger } from '../../src/sim/events';
import { organise } from '../../src/sim/festivals';
import { HANSE, leaveHanse, seasonalHanse } from '../../src/sim/hanse';
import { ensureKingdom } from '../../src/sim/kingdom';
import { legacyMood, reputation, seasonalRents } from '../../src/sim/legacy';
import { marketPrice } from '../../src/sim/market';
import { findSpot } from '../../src/sim/build';
import { makeVillager, newGame } from '../../src/sim/state';
import type { BuildingType, GameState, Rank, Role } from '../../src/sim/types';
import { addVoice, overrideVote, seasonalVoices, voiceOf, votePasses, votesOn } from '../../src/sim/voices';
import { startCampaign } from '../../src/sim/war';
import { taxRateOf } from '../../src/sim/bourg';
import { fixedRng } from '../helpers';

const toDay = (s: GameState, d: number) => { s.tick = d * TICKS_PER_DAY; };
const at = (rank: Rank, day = 200) => { const s = newGame(1); s.rank = rank; toDay(s, day); Object.assign(s.res, { gold: 900, food: 500, wood: 500, stone: 500, tools: 50, ashlar: 200, iron: 50, cloth: 200 }); return s; };
const play = (s: GameState, id: string, choice: string, rng = fixedRng([0.5])) => {
  trigger(s, id);
  resolve(s, rng, EVENTS, choice);
  expect(s.events.pending?.choice, `${id}.${choice}`).toBe(choice);
  const out = s.events.pending?.outcome;
  s.events.pending = null;
  return out;
};
const add = (s: GameState, role: Role) => { const v = makeVillager(s, fixedRng([0.3]), { ageYears: 40, role }); s.villagers.push(v); return v; };
const crowd = (s: GameState, n: number) => { for (let i = 0; i < n; i++) s.villagers.push(makeVillager(s, fixedRng([0.3]), { ageYears: 30 })); };
const standing = (s: GameState, type: BuildingType) => {
  const p = findSpot(s, type, true)!;
  s.buildings.push({ id: s.nextId++, type, x: p.x, y: p.y, built: true, progress: 99 });
};
const city = () => { const s = at('city'); ensureKingdom(s); add(s, 'merchant'); return s; };

describe('M5: the hanse, the league of the merchant towns', () => {
  it('joined in the open: dues of 100 écus a season, the king angry, two towns of the league on the map', () => {
    const s = city();
    const king = s.lord.relation;
    play(s, 'hanse', 'join');
    expect(s.flags.hanse).toBe(true);
    expect(s.rents?.hanse?.gold).toBe(-100);
    expect(s.lord.relation).toBe(king + HANSE.king);
    expect(s.kingdom!.hanse?.island).toBeTruthy();
    expect(s.kingdom!.hanse?.foreign).toBeTruthy();
    const g = s.res.gold;
    seasonalRents(s);
    expect(s.res.gold).toBe(g - 100);
  });
  it('a caravan sells for a quarter more, spices at the market lose their double price, the port is an ally', () => {
    const s = city(), t = city();
    play(t, 'hanse', 'join');
    s.kingdom!.towns.find((x) => x.kind === 'port')!.relation = t.kingdom!.towns.find((x) => x.kind === 'port')!.relation; // same friendship: only the tolls differ
    for (const u of [s, t]) expect(sendCaravan(u, 'port', 'road', { cloth: 2 }, {}, 0).ok).toBe(true);
    expect(t.kingdom!.caravans[0].gold).toBe(Math.round(s.kingdom!.caravans[0].gold * HANSE.caravan));
    expect(marketPrice(t, 'spice', 'buy')).toBe(Math.round(marketPrice(s, 'spice', 'buy') / 2));
    expect(t.kingdom!.towns.find((x) => x.kind === 'port')!.relation).toBeGreaterThanOrEqual(HANSE.portRelation);
    standing(t, 'arsenal');
    crowd(t, 4);
    for (const v of t.villagers.filter((x) => x.role === null)) v.job = 'soldier';
    expect(startCampaign(t, 'port')).toEqual({ ok: false, reason: 'hanse' });
  });
  it('joined in secret: no anger at first; found out (one year in four), the king punishes', () => {
    const s = city();
    const king = s.lord.relation;
    play(s, 'hanse', 'secret');
    expect(s.lord.relation).toBe(king);
    toDay(s, 256); // a spring
    seasonalHanse(s, fixedRng([0.9]));
    expect(s.events.pending).toBeNull();
    seasonalHanse(s, fixedRng([0.1]));
    expect(s.events.pending?.id).toBe('hanse_found');
    s.events.pending = null;
    play(s, 'hanse_found', 'endure');
    expect(s.lord.relation).toBe(king - 40);
    expect(s.events.scheduled.some((e) => e.id === 'lord_punitive')).toBe(true);
  });
  it('one can leave the league: no more dues, Lambert hurt', () => {
    const s = city();
    play(s, 'hanse', 'join');
    const lambert = s.villagers.find((v) => v.role === 'merchant')!, m = lambert.happiness;
    expect(leaveHanse(s).ok).toBe(true);
    expect(s.flags.hanse).toBe(false);
    expect(s.rents?.hanse).toBeUndefined();
    expect(lambert.happiness).toBe(m - 20);
    expect(s.kingdom!.hanse).toBeTruthy(); // the towns once seen stay on the map
  });
});

describe('M4: the three voices of the bourg', () => {
  it('the arbitrations move them (precedence to Lambert: the trades up, the Church down)', () => {
    const s = at('city');
    add(s, 'merchant'); add(s, 'priest');
    play(s, 'precedence', 'merchant');
    expect(voiceOf(s, 'guilds')).toBe(60);
    expect(voiceOf(s, 'church')).toBe(40);
  });
  it('high or low, from the bourg: workshops, newcomers, masses; a strike, a family leaving, a gloom', () => {
    const s = at('bourg');
    const tools = workerYield(s, 'artisan', s.buildings[0]).tools!;
    const rep = reputation(s), mood = legacyMood(s);
    addVoice(s, 'guilds', 30); addVoice(s, 'commons', 30);
    expect(workerYield(s, 'artisan', s.buildings[0]).tools).toBeGreaterThan(tools);
    expect(reputation(s)).toBeCloseTo(rep * 1.2);
    addVoice(s, 'church', -30);
    expect(legacyMood(s)).toBe(mood - 2);
    const t = at('bourg');
    crowd(t, 6);
    addVoice(t, 'guilds', -30); addVoice(t, 'commons', -30);
    const pop = t.villagers.length;
    seasonalVoices(t, fixedRng([0.3]));
    expect(t.buffs.some((b) => b.id === 'strike')).toBe(true);
    expect(workerYield(t, 'artisan', t.buildings[0])).toEqual({});
    expect(t.villagers.length).toBe(pop - 2);
    // and they come back towards the middle, season after season
    expect(voiceOf(t, 'guilds')).toBe(22);
  });
  it('a hamlet has voices, but they weigh nothing before the bourg', () => {
    const s = at('village');
    addVoice(s, 'church', -30);
    expect(legacyMood(s)).toBe(legacyMood(at('village')));
  });
  it('a mass is worth more to a pious town', () => {
    const s = at('bourg'), t = at('bourg');
    for (const u of [s, t]) { standing(u, 'chapel'); for (const v of u.villagers) v.happiness = 40; }
    addVoice(t, 'church', 30);
    organise(s, fixedRng([0.5]), 'mass', 'simple');
    organise(t, fixedRng([0.5]), 'mass', 'simple');
    expect(t.villagers[0].happiness).toBe(s.villagers[0].happiness + 3);
  });
  it('the council votes (Josse): campaigns, the heavy tax, the big buildings; passed if the trades are pleased', () => {
    const s = at('bourg');
    s.flags.council = true;
    expect(votesOn(s, 'campaign')).toBe(false);
    play(s, 'council_vote', 'accept');
    expect(votesOn(s, 'campaign') && votesOn(s, 'tax') && votesOn(s, 'building')).toBe(true);
    expect(votePasses(s)).toBe(true); // 50 + 15
    addVoice(s, 'guilds', -30);
    expect(votePasses(s)).toBe(false);
    const m = s.villagers[0].happiness;
    overrideVote(s);
    expect(voiceOf(s, 'guilds')).toBe(15);
    expect(s.villagers[0].happiness).toBe(m - 3);
    const t = at('bourg');
    t.flags.council = true;
    play(t, 'council_vote', 'tax');
    expect(votesOn(t, 'tax')).toBe(true);
    expect(votesOn(t, 'campaign')).toBe(false);
  });
  it('the mayor: Josse elected (he sets the tax), or an election won by the trades and the commons', () => {
    const s = at('city');
    s.flags.council = true; s.taxRate = 'high';
    play(s, 'mayor', 'elect');
    expect(s.flags.mayor_josse).toBe(true);
    expect(taxRateOf(s)).toBe('normal'); // Josse sets the burghers' tax himself
    const t = at('city');
    t.flags.council = true;
    addVoice(t, 'guilds', 10); addVoice(t, 'commons', 10);
    expect(play(t, 'mayor', 'stand')).toBe('then');
    expect(t.flags.mayor_chief).toBe(true);
    const u = at('city');
    u.flags.council = true;
    addVoice(u, 'guilds', -20);
    expect(play(u, 'mayor', 'stand')).toBe('else');
    expect(u.flags.mayor_josse).toBe(true);
  });
});
