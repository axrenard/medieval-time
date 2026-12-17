import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, DAYS_PER_SEASON } from '../../src/sim/calendar';
import {
  ambassador, ambassadorCandidates, applyEffects, cheat, defaultOrders, engage, joinCourt, recallAmbassador, refused, seasonalCourt, sendAmbassador, sendMail, wards, sendWard,
} from '../../src/sim/court';
import { byRole } from '../../src/sim/people';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';

const linked = (): GameState => {
  const s = newGame(5);
  s.rank = 'village';
  s.tick = 20 * 32 * TICKS_PER_DAY; // the founders' children have grown
  joinCourt(s, 'ABC234', 'aa11bb22', '0'.repeat(32));
  return s;
};

describe('the court of kings, in the game', () => {
  it('a gift leaves the stores and comes back if the server refuses it', () => {
    const s = linked();
    s.res.wood = 50;
    expect(sendMail(s, 'ff00ff00', 'gift', { goods: { wood: 30 } })).toBe(true);
    expect(s.res.wood).toBe(20);
    expect(sendMail(s, 'ff00ff00', 'gift', { goods: { wood: 30 } })).toBe(false);
    refused(s, s.court!.outbox[0]);
    expect(s.res.wood).toBe(50);
  });

  it('no letters before the village', () => {
    const s = linked();
    s.rank = 'hamlet';
    expect(sendMail(s, 'ff00ff00', 'letter', { text: 'Salut' })).toBe(false);
  });

  it('the ambassador leaves the village (their role with them) and comes back when recalled', () => {
    const s = linked();
    const elder = byRole(s, 'elder')!;
    expect(ambassadorCandidates(s).map((v) => v.id)).toContain(elder.id);
    expect(sendAmbassador(s, elder.id, defaultOrders())).toBe(true);
    expect(byRole(s, 'elder')).toBeNull();
    expect(ambassador(s)?.id).toBe(elder.id);
    expect(s.court!.outbox.at(-1)!.body).toMatchObject({ action: 'ambassador', who: { role: 'elder' } });
    expect(recallAmbassador(s)).toBe(true);
    expect(byRole(s, 'elder')?.id).toBe(elder.id);
  });

  it('effects are applied once, then acknowledged', () => {
    const s = linked();
    const gold = s.res.gold;
    applyEffects(s, [{ id: 'e1', kind: 'res', res: { gold: 40 } }]);
    applyEffects(s, [{ id: 'e1', kind: 'res', res: { gold: 40 } }]);
    expect(s.res.gold).toBe(gold + 40);
    expect(s.court!.ack).toEqual(['e1']);
  });

  it('a buff counts in this game’s seasons; a debt is paid as far as the coffers go', () => {
    const s = linked();
    applyEffects(s, [{ id: 'b', kind: 'buff', buff: 'court_tolls', seasons: 2 }]);
    expect(s.buffs.find((b) => b.id === 'court_tolls')!.until).toBe(Math.floor(s.tick / TICKS_PER_DAY) + 2 * DAYS_PER_SEASON);
    s.res.gold = 30;
    applyEffects(s, [{ id: 'p', kind: 'pay', gold: 100, to: 'ff00ff00' }]);
    expect(s.res.gold).toBe(0);
    expect(s.court!.outbox.at(-1)!.body).toEqual({ action: 'paid', effect: 'p', gold: 30 });
  });

  it('soldiers sent to a crusade come home, less the fallen', () => {
    const s = linked();
    const men = s.villagers.filter((v) => v.role === null && v.parents.length === 0).slice(0, 3);
    for (const v of men) v.job = 'soldier';
    expect(engage(s, 'p1', 3)).toBe(true);
    expect(s.away.filter((v) => v.crusade)).toHaveLength(3);
    const pop = s.villagers.length;
    applyEffects(s, [{ id: 's', kind: 'soldiers', back: 2, lost: 1 }]);
    expect(s.villagers.length).toBe(pop + 2);
    expect(s.away.some((v) => v.crusade)).toBe(false);
  });

  it('a ward goes to a friend and comes back courtly', () => {
    const s = linked();
    s.tick = 2 * 32 * TICKS_PER_DAY; // the chief's children are 9 and 6
    const kid = wards(s)[0];
    expect(sendWard(s, 'ff00ff00', kid.id)).toBe(true);
    expect(s.villagers.includes(kid)).toBe(false);
    applyEffects(s, [{ id: 'c', kind: 'child', vid: kid.id, trait: 'courtly' }]);
    expect(s.villagers.find((v) => v.id === kid.id)?.traits).toContain('courtly');
  });

  it('contracts deliver each season, from the stores; the league pays its dues and its counting houses', () => {
    const s = linked();
    s.rank = 'bourg';
    s.res.stone = 25;
    s.court!.view = {
      code: 'ABC234', week: 1, weekEnds: 0, now: 0, kings: [],
      contracts: [{ id: 'k1', from: 'aa11bb22', to: 'ff00ff00', good: 'stone', qty: 20, seasons: 4, left: 4, price: 50, active: true }],
      league: { name: 'Ligue', members: ['aa11bb22', 'ff00ff00', 'cc00cc00'], secret: false },
    };
    seasonalCourt(s);
    expect(s.res.stone).toBe(5);
    expect(s.court!.outbox.at(-1)!.body).toEqual({ action: 'deliver', contract: 'k1' });
    expect(s.rents!.court_league.gold).toBe(-20);
    seasonalCourt(s);
    expect(s.res.stone).toBe(5); // short: nothing leaves
  });

  it('the cheat code food100 gives 100 food, nothing else does', () => {
    const s = linked();
    const food = s.res.food;
    expect(cheat(s, ' FOOD100 ')).toBe(true);
    expect(s.res.food).toBe(food + 100);
    expect(cheat(s, 'food1000')).toBe(false);
    expect(s.res.food).toBe(food + 100);
  });

  it('the link to the court is kept in the save', () => {
    const s = linked();
    const g = deserialize(serialize(s));
    expect(g.court?.code).toBe('ABC234');
  });
});
