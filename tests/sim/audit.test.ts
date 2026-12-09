import { describe, expect, it, vi } from 'vitest';
import { EVENTS } from '../../src/content/events';
import type { EventDef } from '../../src/content/eventTypes';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { dailyCaravans } from '../../src/sim/caravans';
import { foundVillage, seasonalDomain, settleRevolt } from '../../src/sim/domain';
import { economyTick, storageCapacity } from '../../src/sim/economy';
import { dismiss, resolve, trigger } from '../../src/sim/events';
import { ensureKingdom } from '../../src/sim/kingdom';
import { revoltDays } from '../../src/sim/legacy';
import { marketTrade } from '../../src/sim/market';
import { chief, childrenOf } from '../../src/sim/people';
import { killVillager } from '../../src/sim/population';
import { burnHomes, pillage } from '../../src/sim/ruins';
import { createStore, deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import { step } from '../../src/sim/tick';
import { successionCandidates } from '../../src/sim/succession';
import { REVOLT } from '../../src/content/balance';
import { seasonalVoices } from '../../src/sim/voices';
import { campaignStep } from '../../src/sim/war';
import type { Building, GameState, Villager } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const cemetery = (s: GameState) => { const b: Building = { id: s.nextId++, type: 'cemetery', x: 0, y: 0, built: true, progress: 0 }; s.buildings.push(b); return b; };
const city = () => { const s = newGame(3); for (const n of s.neighbors) n.absorbed = 'union'; s.rank = 'city'; ensureKingdom(s); return s; };
const anon = (s: GameState) => s.villagers.find((v) => v.role === null && v.birthDay < dayOf(s.tick) - 20 * DAYS_PER_YEAR)!;

describe('storage overflow', () => {
  it('the market refuses a lot the storehouse cannot hold', () => {
    const s = newGame(1);
    s.rank = 'bourg'; s.res.gold = 1000; s.res.wood = storageCapacity(s);
    expect(marketTrade(s, 'wood', 'buy')).toEqual({ ok: false, reason: 'storage' });
    expect(s.res.gold).toBe(1000);
  });
  it('a caravan coming home to full stores: the player is told what is lost', () => {
    const s = city();
    const cap = storageCapacity(s);
    s.res.wood = cap;
    s.kingdom!.caravans.push({ id: 1, town: 'port', route: 'road', sell: {}, buy: { wood: 2 }, gold: 0, escort: [], depart: 0, arrive: 0, back: 0, robbed: false });
    dailyCaravans(s, fixedRng([0.99]));
    expect(s.res.wood).toBe(cap);
    const a = s.alerts.find((x) => x.key === 'alert.storageLost');
    expect(a?.params).toMatchObject({ res: 'wood' });
    expect(a!.params!.n).toBeGreaterThan(0);
  });
  it('a village delivery to full stores is clipped with an alert', () => {
    const s = city();
    s.res.food = storageCapacity(s);
    s.tick = DAYS_PER_SEASON * TICKS_PER_DAY;
    seasonalDomain(s, fixedRng([0.5]));
    expect(s.res.food).toBe(storageCapacity(s));
    expect(s.alerts.some((x) => x.key === 'alert.storageLost' && x.params?.res === 'food')).toBe(true);
  });
  it('an event giving goods beyond the stores', () => {
    const DEFS: EventDef[] = [{ id: 'gift', when: [], weight: 0, forced: true, choices: [{ id: 'ok', effects: [{ res: 'stone', add: 500 }] }] }];
    const s = newGame(1);
    s.res.stone = storageCapacity(s) - 10;
    trigger(s, 'gift'); resolve(s, fixedRng([0.5]), DEFS, 'ok');
    expect(s.res.stone).toBe(storageCapacity(s));
    expect(s.alerts.find((x) => x.key === 'alert.storageLost')?.params).toEqual({ n: 490, res: 'stone' });
  });
});

describe('deaths at war go through killVillager', () => {
  it('the king’s war: a grave, the alert and the chronicle', () => {
    const DEFS: EventDef[] = [{ id: 'back', when: [], weight: 0, forced: true, choices: [{ id: 'ok', effects: [{ warReturn: true }] }] }];
    const s = newGame(1);
    s.tick = 400 * TICKS_PER_DAY;
    const yard = cemetery(s);
    const v = anon(s);
    s.villagers.splice(s.villagers.indexOf(v), 1); v.war = true; v.levy = 0; s.away.push(v);
    trigger(s, 'back'); resolve(s, fixedRng([0]), DEFS, 'ok');
    expect(yard.graves).toBe(1);
    expect(s.away).not.toContain(v);
    expect(s.alerts.some((a) => a.key === 'alert.war.dead' && a.params?.name === v.name)).toBe(true);
    expect(s.chronicle.at(-1)).toMatchObject({ key: 'chronicle.war.dead', params: { name: v.name, lord: s.lord.name } });
  });
  it('a campaign: the fallen get a grave and a line in the chronicle', () => {
    const s = city();
    s.tick = 210 * TICKS_PER_DAY;
    s.kingdom!.campaign = { town: 'mine', depart: 200, arrive: 205, villageMen: 0, bonus: 0, k: 1, stage: 'siege' };
    const yard = cemetery(s);
    const v = anon(s);
    s.villagers.splice(s.villagers.indexOf(v), 1); v.campaign = true; s.away.push(v);
    campaignStep(s, fixedRng([0]), 'assault');
    expect(yard.graves).toBe(1);
    expect(s.away).not.toContain(v);
    expect(s.villagers).not.toContain(v);
    expect(s.chronicle.some((e) => e.key === 'chronicle.campaign.dead' && e.params?.name === v.name)).toBe(true);
  });
});

describe('pillage and ruins', () => {
  it('nobody lives or works in a pillaged building', () => {
    const s = newGame(1);
    const hut = s.buildings.find((b) => b.built && b.type === 'hut')!;
    for (const v of s.villagers) { v.home = hut.id; v.work = hut.id; }
    s.buildings = s.buildings.filter((b) => b === hut || b.type === 'council');
    pillage(s, fixedRng([0]), 1);
    expect(hut.ruined).toBe(true);
    expect(s.villagers.every((v) => v.home === null && v.work === null)).toBe(true);
  });
  it('a worker whose workplace is not standing makes nothing', () => {
    const s = newGame(1);
    const v = anon(s);
    const site: Building = { id: s.nextId++, type: 'woodcutter', x: 0, y: 0, built: false, progress: 0 };
    s.buildings.push(site);
    s.villagers = [v]; v.job = 'woodcutter'; v.work = site.id; v.sick = false;
    s.res.wood = 10;
    economyTick(s);
    expect(s.res.wood).toBe(10);
  });
  it('burnHomes: the people of a burnt home are homeless', () => {
    const s = newGame(1);
    const lived = s.buildings.filter((b) => b.type === 'hut' && s.villagers.some((v) => v.home === b.id));
    burnHomes(s, fixedRng([0]), 1);
    const burnt = lived.filter((b) => b.ruined);
    expect(burnt).toHaveLength(1);
    expect(s.villagers.some((v) => v.home === burnt[0].id)).toBe(false);
    expect(s.alerts.at(-1)?.key).toBe('alert.fire');
  });
});

describe('revolt', () => {
  it('waits REVOLT.days of gloom', () => {
    const s = newGame(1);
    expect(revoltDays(s)).toBe(REVOLT.days);
  });
});

describe('strike buffs', () => {
  it('expired buffs are dropped when a new strike begins', () => {
    const s = newGame(1);
    s.rank = 'bourg';
    s.voices = { church: 50, guilds: 0, commons: 50 };
    s.tick = 100 * TICKS_PER_DAY;
    s.buffs = [{ id: 'strike', until: 90 }, { id: 'fastBuild', until: 100 }, { id: 'tools', until: 101 }];
    seasonalVoices(s, fixedRng([0.5]));
    expect(s.buffs.map((b) => b.id)).toEqual(['tools', 'strike']);
  });
});

describe('save', () => {
  it('a non-finite stock is reset to 0, not a corrupt save', () => {
    const s = newGame(1);
    s.res.wood = NaN;
    const g = deserialize(serialize(s));
    expect(g.res.wood).toBe(0);
  });
  it('checks the stored save only when it is not the one it read or wrote', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } } as unknown as Storage;
    const store = createStore(storage, 'k');
    expect(store.save(newGame(1))).toBe(true);
    const parse = vi.spyOn(JSON, 'parse');
    expect(store.save(newGame(2))).toBe(true);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(data.has('k/backup')).toBe(false);
    // something unreadable written behind its back is still kept
    data.set('k', 'garbage');
    expect(store.save(newGame(3))).toBe(true);
    expect(data.get('k/backup')).toBe('garbage');
  });
});

describe('domain ids', () => {
  it('a village founded after one was released never takes its id', () => {
    const s = city();
    s.res.gold = 10000;
    for (let i = 0; i < 12; i++) s.villagers.push({ ...anon(s), id: s.nextId++, spouse: null, home: null, role: null });
    const site = (k: number) => [0, 1, 2, 3, 4, 5, 6, 7].find((x) => !s.kingdom!.villages.some((v) => v.site === x) && !Object.keys(s.kingdom!.lostSites ?? {}).includes(String(x)) && foundVillage(s, x, fixedRng([0.5])).ok) ?? k;
    site(0);
    const first = s.kingdom!.villages.at(-1)!;
    settleRevolt(s, first.id, 'release', fixedRng([0.5]));
    site(0);
    const second = s.kingdom!.villages.at(-1)!;
    expect(second.origin).toBe('founded');
    expect(second.id).not.toBe(first.id);
  });
});

describe('regency', () => {
  const choose = (s: GameState, id: string) => { resolve(s, fixedRng([0.5]), EVENTS, id); dismiss(s); };
  const setAge = (s: GameState, v: Villager, years: number) => { v.birthDay = dayOf(s.tick) - years * DAYS_PER_YEAR - 1; };
  it('a chief chosen after the regent died is not deposed when the heir comes of age', () => {
    const s = newGame(1);
    const c = chief(s)!;
    const heir = childrenOf(s, c.id).sort((x, y) => x.birthDay - y.birthDay)[0];
    setAge(s, heir, 10);
    killVillager(s, c, 'age');
    trigger(s, 'succession'); choose(s, `regency:${heir.id}`);
    const regent = chief(s)!;
    killVillager(s, regent, 'age');
    trigger(s, 'succession');
    const other = successionCandidates(s).find((x) => x.kind === 'notable')!;
    choose(s, `cand:${other.id}`);
    expect(chief(s)!.id).toBe(other.id);
    expect(s.events.scheduled.some((e) => e.id === 'succession_regency_end')).toBe(false);
  });
});
