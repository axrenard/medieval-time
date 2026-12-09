// The faces' arcs (Axel, 02/12): each character's story, with a plot, a moral and choices that weigh later on.
import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { choicesOf, eligible, holds, resolve, textParams, trigger } from '../../src/sim/events';
import { byRole, chief, isFace, wiseWoman } from '../../src/sim/people';
import { deserialize } from '../../src/sim/save';
import { makeVillager, newGame } from '../../src/sim/state';
import type { GameState, Rank, Role } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const def = (id: string) => EVENTS.find((d) => d.id === id)!;
const toDay = (s: GameState, d: number) => { s.tick = d * TICKS_PER_DAY; };
/** Opens the event, makes the choice, closes it; returns which way it went. */
const play = (s: GameState, id: string, choice: string, rng = fixedRng([0.5])) => {
  trigger(s, id);
  resolve(s, rng, EVENTS, choice);
  const out = s.events.pending?.outcome;
  expect(s.events.pending?.choice, `${id}.${choice}`).toBe(choice);
  s.events.pending = null;
  return out;
};
const crowd = (s: GameState, n: number) => { for (let i = 0; i < n; i++) s.villagers.push(makeVillager(s, fixedRng([0.3]), { ageYears: 30 })); };
const add = (s: GameState, role: Role) => { const v = makeVillager(s, fixedRng([0.3]), { ageYears: 40, role }); s.villagers.push(v); return v; };
const drop = (s: GameState, role: Role) => { s.villagers = s.villagers.filter((v) => v.role !== role); };
const at = (rank: Rank, day = 200) => { const s = newGame(1); s.rank = rank; toDay(s, day); s.res.gold = 500; s.res.food = 500; s.res.iron = 50; return s; };
const ids = (s: GameState, id: string) => choicesOf(s, def(id)).map((c) => c.id);

describe('Aldric: an ambition stifled turns against you', () => {
  it('remembers being put down, refused his wedding, beaten at wrestling', () => {
    const s = at('hamlet', 40);
    expect(holds(s, { grudge: 1 })).toBe(false);
    play(s, 'ambitious_challenge', 'rebuke');
    expect(holds(s, { grudge: 1 })).toBe(true);
    play(s, 'ambitious_wedding', 'refuse');
    expect(holds(s, { grudge: 2 })).toBe(true);
    const t = at('hamlet', 40);
    play(t, 'ambitious_challenge', 'duel', fixedRng([0.1])); // the chief wins
    expect(holds(t, { grudge: 1 })).toBe(true);
    const u = at('hamlet', 40);
    play(u, 'ambitious_challenge', 'works');
    expect(holds(u, { grudge: 1 })).toBe(false);
  });
  it('his share of the cleared land: a promise made in the village, a broken one counts double in the bourg', () => {
    const s = at('village');
    expect(eligible(s, def('aldric_share'))).toBe(false);
    play(s, 'aldric_clearing', 'allow');
    expect(eligible(s, def('aldric_share'))).toBe(true);
    play(s, 'aldric_share', 'promise');
    s.rank = 'bourg';
    expect(play(s, 'night_watch', 'no')).toBe('then');
    expect(holds(s, { grudge: 2 })).toBe(true);
    const t = at('bourg');
    t.flags.aldric_promise = true;
    play(t, 'night_watch', 'set');
    expect(t.flags.aldric_sergeant).toBe(true);
    expect(holds(t, { grudge: 1 })).toBe(false);
  });
  it('passed over for the stranger a second time, he leaves to join the band at the ford', () => {
    const s = at('city');
    add(s, 'captain');
    expect(eligible(s, def('sergeant_captain'))).toBe(true);
    expect(play(s, 'sergeant_captain', 'bertrand')).toBe('else');
    expect(byRole(s, 'ambitious')).not.toBeNull();
    const t = at('city');
    add(t, 'captain');
    play(t, 'ambitious_challenge', 'rebuke');
    expect(play(t, 'sergeant_captain', 'bertrand')).toBe('then');
    expect(byRole(t, 'ambitious')).toBeNull();
    expect(t.flags.aldric_brigand).toBe(true);
    const u = at('city');
    add(u, 'captain');
    play(u, 'sergeant_captain', 'aldric');
    expect(byRole(u, 'captain')).toBeNull();
  });
  it('the conspiracy comes only from a deep grudge; letting it be makes him chief', () => {
    const s = at('city');
    play(s, 'ambitious_challenge', 'rebuke');
    expect(eligible(s, def('conspiracy'))).toBe(false);
    play(s, 'ambitious_wedding', 'refuse');
    expect(eligible(s, def('conspiracy'))).toBe(true);
    play(s, 'conspiracy', 'nothing');
    expect(chief(s)?.name).toBe('Aldric');
    const t = at('city');
    t.villagers.push(...Array.from({ length: 6 }, () => makeVillager(t, fixedRng([0.3]), { ageYears: 30 })));
    const before = t.villagers.length;
    play(t, 'conspiracy', 'arrest');
    expect(byRole(t, 'ambitious')).toBeNull();
    expect(t.villagers.length).toBe(before - 4);
    const u = at('city');
    play(u, 'ambitious_challenge', 'rebuke');
    play(u, 'ambitious_wedding', 'refuse');
    play(u, 'conspiracy', 'offer');
    expect(holds(u, { grudge: 1 })).toBe(false);
  });
});

describe('Bertille: what is passed on outlives us', () => {
  const apprentice = (s: GameState) => { s.flags.healer = true; return byRole(s, 'healer')!; };
  it('her first fever alone: she cures and grows sure, or loses one and doubts', () => {
    const s = at('village', 70);
    apprentice(s);
    s.villagers.slice(1, 5).forEach((v) => (v.sick = true));
    expect(eligible(s, def('first_fever'))).toBe(true);
    expect(play(s, 'first_fever', 'let', fixedRng([0.1]))).toBe('then');
    expect(s.flags.bertille_sure).toBe(true);
    expect(s.villagers.some((v) => v.sick)).toBe(false);
    const t = at('village', 70);
    apprentice(t);
    crowd(t, 4);
    const before = t.villagers.length;
    expect(play(t, 'first_fever', 'let', fixedRng([0.9]))).toBe('else');
    expect(t.flags.bertille_doubt).toBe(true);
    expect(t.villagers.length).toBe(before - 1);
  });
  it('the witch trial, after Ermengarde: handed to the Church, she leaves for good', () => {
    const s = at('bourg');
    apprentice(s);
    add(s, 'priest');
    expect(eligible(s, def('witch_trial'))).toBe(false); // Ermengarde still lives
    drop(s, 'elder');
    expect(eligible(s, def('witch_trial'))).toBe(true);
    play(s, 'witch_trial', 'church');
    expect(byRole(s, 'healer')).toBeNull();
    expect(wiseWoman(s)).toBeNull();
  });
  it('hidden at Anselme’s, there are no remedies for a season, then she comes back', () => {
    const s = at('bourg');
    apprentice(s);
    add(s, 'priest');
    drop(s, 'elder');
    play(s, 'witch_trial', 'hide');
    expect(wiseWoman(s)).toBeNull();
    expect(s.events.scheduled.some((e) => e.id === 'healer_back')).toBe(true);
    play(s, 'healer_back', 'welcome');
    expect(wiseWoman(s)?.name).toBe('Bertille');
  });
  it('the great plague: the quarantine needs a wise woman, and her past decides the dead', () => {
    const s = at('city');
    crowd(s, 20);
    drop(s, 'elder');
    expect(ids(s, 'great_plague')).not.toContain('quarantine');
    apprentice(s);
    expect(ids(s, 'great_plague')).toContain('quarantine');
    s.flags.bertille_sure = true;
    s.flags.bertille_known = true;
    let before = s.villagers.length;
    expect(play(s, 'great_plague', 'quarantine')).toBe('then');
    expect(s.villagers.length).toBe(before);
    const t = at('city');
    crowd(t, 20);
    drop(t, 'elder');
    apprentice(t);
    t.flags.bertille_doubt = true;
    before = t.villagers.length;
    expect(play(t, 'great_plague', 'quarantine')).toBe('else');
    expect(t.villagers.length).toBe(before - 3);
    const u = at('city');
    crowd(u, 20);
    before = u.villagers.length;
    play(u, 'great_plague', 'wait');
    expect(u.villagers.length).toBe(before - 4);
  });
});

describe('Garin: a hungry man becomes a thief or a man', () => {
  it('given a place, he lives in the village as one of the story’s faces', () => {
    const s = at('hamlet', 20);
    play(s, 'thief', 'welcome');
    const garin = byRole(s, 'rogue')!;
    expect(garin.name).toBe('Garin');
    expect(isFace(garin)).toBe(true);
  });
  it('the band at the ford is his when he was shamed or spared, another’s when he was hanged or kept', () => {
    const ev = { id: 'brigands', subject: null, neighbor: null, choice: null, outcome: null };
    for (const [choice, band] of [['pillory', true], ['hide', true], ['judge', true], ['lord', false], ['welcome', false]] as const) {
      const s = at('hamlet', 20);
      play(s, 'thief', choice);
      expect(textParams(s, ev).band === 'Garin le Borgne', choice).toBe(band);
    }
  });
  it('spared, he can be talked into guarding the ford: no more brigands', () => {
    const s = at('hamlet', 20);
    play(s, 'thief', 'hide');
    s.rank = 'bourg';
    expect(ids(s, 'brigands')).toContain('talk');
    expect(eligible(s, def('brigands'))).toBe(true);
    play(s, 'brigands', 'talk');
    expect(eligible(s, def('brigands'))).toBe(false);
    const t = at('bourg');
    expect(ids(t, 'brigands')).not.toContain('talk');
  });
  it('suspected when his old companions come, he leaves with them and leads them', () => {
    const s = at('hamlet', 20);
    play(s, 'thief', 'welcome');
    s.rank = 'village';
    expect(eligible(s, def('old_companions'))).toBe(true);
    play(s, 'old_companions', 'watch');
    expect(byRole(s, 'rogue')).toBeNull();
    expect(s.flags.garin_band).toBe(true);
  });
});

describe('the others', () => {
  it('Lambert remembers the night in the snow: his loan costs no interest', () => {
    const s = at('hamlet', 100);
    play(s, 'snow_peddler', 'welcome');
    s.rank = 'bourg';
    add(s, 'merchant');
    expect(ids(s, 'merchant_repay')).toEqual(['friend', 'default']);
    const gold = s.res.gold;
    play(s, 'merchant_repay', 'friend');
    expect(s.res.gold).toBe(gold - 60);
    const t = at('bourg');
    add(t, 'merchant');
    expect(ids(t, 'merchant_repay')).toEqual(['repay', 'default']);
  });
  it('Lambert ruined: let him sink and he leaves', () => {
    const s = at('bourg');
    add(s, 'merchant');
    expect(eligible(s, def('lambert_ruin'))).toBe(true);
    play(s, 'lambert_ruin', 'sink');
    expect(byRole(s, 'merchant')).toBeNull();
  });
  it('Guérin’s famine follows the first day of doubt', () => {
    const s = at('village');
    add(s, 'miller');
    s.weather = 'drought';
    play(s, 'miller_flour', 'trust');
    expect(eligible(s, def('famine_trusted'))).toBe(true);
    expect(eligible(s, def('famine_fined'))).toBe(false);
    s.res.food = 0; // room in the stores
    const food = s.res.food;
    play(s, 'famine_trusted', 'thank');
    expect(s.res.food).toBe(food + 40);
    play(s, 'miller_flour', 'fine');
    expect(s.flags.miller_trusted).toBe(false);
    expect(s.flags.miller_fined).toBe(true);
  });
  it('Bérenger’s kept lie comes out at the coronation', () => {
    const s = at('kingdom');
    expect(play(s, 'rank_kingdom', 'continue')).toBe('then');
    s.flags.relic_lie = true;
    expect(play(s, 'rank_kingdom', 'continue')).toBe('else');
  });
  it('Bérenger leaves to be a canon: a friend at court', () => {
    const s = at('city');
    add(s, 'priest');
    const rel = s.lord.relation;
    play(s, 'canon', 'let');
    expect(byRole(s, 'priest')).toBeNull();
    expect(s.lord.relation).toBe(rel + 15);
  });
  it('a face gone for good does not come back when the game is loaded', () => {
    const s = at('city');
    add(s, 'priest');
    add(s, 'merchant');
    play(s, 'canon', 'let');
    play(s, 'lambert_ruin', 'sink');
    const loaded = deserialize(JSON.stringify(s));
    expect(byRole(loaded, 'priest')).toBeNull();
    expect(byRole(loaded, 'merchant')).toBeNull();
  });
  it('Anselme recalled to his abbey: the school closes', () => {
    const s = at('village');
    add(s, 'priest');
    s.flags.school = true;
    expect(eligible(s, def('friar_recall'))).toBe(true);
    play(s, 'friar_recall', 'go');
    expect(byRole(s, 'friar')).toBeNull();
    expect(s.flags.school).toBe(false);
  });
  it('Ysabeau’s lances for the king come back against our own', () => {
    const s = at('bourg');
    add(s, 'smith');
    play(s, 'king_order', 'forge');
    expect(s.events.scheduled.some((e) => e.id === 'lances_turned')).toBe(true);
  });
});
