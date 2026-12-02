import { describe, expect, it } from 'vitest';
import type { Effect, EventDef } from '../../src/content/eventTypes';
import { EVENTS } from '../../src/content/events';
import { fr } from '../../src/i18n/fr';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { choiceAllowed, choicesOf, dismiss, resolve } from '../../src/sim/events';
import { setJobTarget } from '../../src/sim/jobs';
import { createRng } from '../../src/sim/rng';
import { newGame } from '../../src/sim/state';
import { step } from '../../src/sim/tick';
import type { BuildingType } from '../../src/sim/types';

const PARAMS = new Set(['hamlet', 'chief', 'elder', 'ambitious', 'carpenter', 'friar', 'miller', 'smith', 'priest', 'merchant', 'healer', 'rogue', 'band', 'subject', 'lord', 'neighbor', 'neighborChief', 'tax', 'village', 'town']);
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const paramsOf = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
const branches = (effects: Effect[]): boolean => effects.some((e) => 'chance' in e || 'when' in e);
const laters = (effects: Effect[]): string[] =>
  effects.flatMap((e) => ('later' in e ? [e.later] : 'then' in e ? [...laters(e.then), ...laters(e.otherwise ?? [])] : []));
const isStatic = (d: EventDef) => !d.dynamic;

describe('event content', () => {
  it('has unique ids and 1 to 5 choices per event', () => {
    expect(new Set(EVENTS.map((d) => d.id)).size).toBe(EVENTS.length);
    for (const d of EVENTS.filter(isStatic)) {
      expect(d.choices.length, d.id).toBeGreaterThanOrEqual(1);
      expect(d.choices.length, d.id).toBeLessThanOrEqual(5);
      expect(new Set(d.choices.map((c) => c.id)).size, d.id).toBe(d.choices.length);
    }
  });
  it('only schedules follow-ups that exist', () => {
    const ids = new Set(EVENTS.map((d) => d.id));
    for (const d of EVENTS) for (const c of d.choices) for (const l of laters(c.effects)) expect(ids.has(l), `${d.id} → ${l}`).toBe(true);
  });
  it('has every text, short enough, with known names only', () => {
    const check = (key: string, max: number) => {
      expect(fr[key], key).toBeTypeOf('string');
      expect(words(fr[key]), key).toBeLessThanOrEqual(max);
      for (const p of paramsOf(fr[key])) expect(PARAMS.has(p), `${key}: {${p}}`).toBe(true);
    };
    for (const d of EVENTS) {
      check(`event.${d.id}.title`, 8);
      check(`event.${d.id}.text`, 60);
      for (const c of d.choices) {
        check(`event.${d.id}.choice.${c.id}`, 12);
        check(`event.${d.id}.result.${c.id}`, 30);
        if (branches(c.effects)) check(`event.${d.id}.result.${c.id}.else`, 30);
        if (c.chronicle) check(`chronicle.${d.id}.${c.id}`, 30);
      }
    }
    for (const k of ['cand', 'regency']) {
      expect(fr[`event.succession.choice.${k}`]).toBeTypeOf('string');
      expect(fr[`event.succession.result.${k}`]).toBeTypeOf('string');
    }
  });
  it('has exactly two moral choices and three choices for a kind of chief', () => {
    expect(EVENTS.filter((d) => d.moral).map((d) => d.id).sort()).toEqual(['fever_family', 'thief']);
    const byTrait = EVENTS.flatMap((d) => d.choices).filter((c) => c.requires?.some((r) => 'chiefTrait' in r));
    expect(byTrait.length).toBeGreaterThanOrEqual(3);
  });
});

describe('event pacing', () => {
  it('shows a varied story in 4 years without repeating too soon (random choices)', { timeout: 60000 }, () => {
    let distinct = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = newGame(seed);
      const rng = createRng(seed);
      const sites = (['field', 'woodcutter', 'hunter'] as BuildingType[]).map((t) => { const p = findSpot(s, t)!; return placeBuilding(s, t, p.x, p.y)!; });
      let staffed = false;
      const fired = new Map<string, number[]>();
      while (s.tick < 128 * TICKS_PER_DAY && !s.ended) {
        step(s);
        if (!staffed && sites.every((b) => b.built)) {
          for (const j of ['farmer', 'woodcutter', 'hunter'] as const) setJobTarget(s, j, 2);
          staffed = true;
        }
        const ev = s.events.pending;
        if (ev && ev.choice === null) {
          const def = EVENTS.find((d) => d.id === ev.id)!;
          fired.set(ev.id, [...(fired.get(ev.id) ?? []), dayOf(s.tick)]);
          const allowed = choicesOf(s, def).filter((c) => choiceAllowed(s, def, c));
          const choice = allowed.length ? rng.pick(allowed) : undefined; // players vary: any allowed choice
          if (choice) resolve(s, rng, EVENTS, choice.id); else s.events.pending = null;
          dismiss(s);
        }
      }
      distinct += fired.size;
      for (const [id, days] of fired) {
        const def = EVENTS.find((d) => d.id === id)!;
        if (def.forced || def.once) continue;
        // an offer to settle comes back up to twice as soon in a happy village (x 2 x happiness / 100)
        const gap = (def.cooldown ?? 64) / (def.welcoming ? 2 : 1);
        for (let i = 1; i < days.length; i++) expect(days[i] - days[i - 1], id).toBeGreaterThanOrEqual(gap);
      }
    }
    expect(distinct / 20).toBeGreaterThanOrEqual(12);
  });
});
