import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { NOTABLES } from '../../src/content/names';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { choicesOf, dailyEvents, eligible, resolve, trigger } from '../../src/sim/events';
import { byRole } from '../../src/sim/people';
import { makeVillager, newGame } from '../../src/sim/state';
import { createRng } from '../../src/sim/rng';
import { fr as FR } from '../../src/i18n/fr';
import { step } from '../../src/sim/tick';
import { fixedRng } from '../helpers';

const def = (id: string) => EVENTS.find((d) => d.id === id)!;

describe('review fixes', () => {
  it('writes a winter without firewood with its dead (natural deaths count)', () => {
    let written = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const s = newGame(seed);
      s.tick = 24 * TICKS_PER_DAY + 6;
      s.weather = 'snow';
      while (s.tick < 32 * TICKS_PER_DAY + 1 && !s.ended) { s.res.wood = 0; s.res.food = 150; s.events.pending = null; step(s); }
      if (s.chronicle.some((e) => e.key === 'chronicle.winter.deaths')) written++;
    }
    expect(written).toBeGreaterThanOrEqual(4);
  });
  it('drops a revolt when Aldric is gone', () => {
    const s = newGame(1);
    s.villagers = s.villagers.filter((v) => v.role !== 'ambitious');
    s.events.scheduled.push({ day: 0, id: 'revolt', subject: null, neighbor: null });
    s.events.lastRandomDay = 999;
    dailyEvents(s, fixedRng([0.99]), EVENTS);
    expect(s.events.pending).toBeNull();
  });
  it('says the promise was kept when a well stands', () => {
    const s = newGame(1);
    s.buildings.push({ id: s.nextId++, type: 'well', x: 0, y: 0, built: true, progress: 2 });
    trigger(s, 'revolt_check');
    resolve(s, fixedRng([0.5]), EVENTS, 'answer');
    expect(s.events.pending?.outcome).toBe('then');
    expect(s.events.scheduled.some((e) => e.id === 'revolt')).toBe(false);
  });
  it('never accuses a notable of strange words', () => {
    const s = newGame(1);
    s.villagers = s.villagers.filter((v) => v.role !== null || v.parents.length > 0); // only notables, the chief and children
    const rng = createRng(2);
    while (s.villagers.length < 12) s.villagers.push(makeVillager(s, rng, { ageYears: 5 })); // enough souls for the event
    expect(eligible(s, def('friar_strange_words'))).toBe(false);
  });
  it('gives no founder the name of a notable', () => {
    const fixed = new Set(Object.values(NOTABLES).map((n) => n.name));
    for (let seed = 1; seed <= 60; seed++) {
      const s = newGame(seed);
      for (const v of s.villagers) if (!v.role || v.role === 'chief') expect(fixed.has(v.name), `seed ${seed}: ${v.name}`).toBe(false);
    }
  });
  it('lets an educated chief see choices of their own', () => {
    for (const trait of ['lettered', 'seasoned', 'courtly', 'woodwise']) {
      const has = EVENTS.some((d) => d.choices.some((c) => c.requires?.some((r) => 'chiefTrait' in r && r.chiefTrait === trait)));
      expect(has, trait).toBe(true);
    }
  });
  it('never names someone the event cannot count on', () => {
    // a {role} in a text needs that role alive: in the event's conditions, or in the choice's own requirements
    const fr = Object.entries(FR);
    const roles = ['elder', 'ambitious', 'carpenter', 'friar', 'healer', 'miller', 'smith', 'priest', 'merchant', 'rogue'];
    for (const d of EVENTS) {
      // { wise: true }: Ermengarde, or Bertille after her, answers to {elder}
      const sure = new Set(d.when.flatMap((c) => ('alive' in c && c.is !== false ? [c.alive] : 'wise' in c ? ['elder'] : [])));
      for (const [key, text] of fr) {
        if (!key.startsWith(`event.${d.id}.`)) continue;
        const choiceId = key.split('.')[3];
        const choice = d.choices.find((c) => c.id === choiceId);
        const local = new Set(choice?.requires?.flatMap((r) => ('alive' in r && r.is !== false ? [r.alive] : 'wise' in r ? ['elder'] : [])) ?? []);
        // Ermengarde's farewell names Bertille only in the outcome where she takes her place
        if (key.startsWith('event.elder_farewell.result.') && !key.endsWith('.else')) continue;
        for (const r of roles) if (text.includes(`{${r}}`)) expect(sure.has(r as never) || local.has(r as never), `${key} uses {${r}}`).toBe(true);
      }
    }
    expect(byRole(newGame(1), 'friar')).not.toBeNull();
  });
});

describe('choices that need someone', () => {
  it('hides the letters when the friar is gone', () => {
    const s = newGame(1);
    s.villagers = s.villagers.filter((v) => v.role !== 'friar');
    expect(choicesOf(s, def('education')).map((c) => c.id)).not.toContain('letters');
  });
});
