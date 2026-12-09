import type { Cond, EventDef } from '../content/eventTypes';
import { FESTIVALS } from '../content/festivals';
import { ALL_NOTABLES as NOTABLES } from '../content/names';
import { t } from '../i18n/t';
import { choiceAllowed } from '../sim/events';
import { festivalBlock, festivalWait, organise } from '../sim/festivals';
import type { GameState, Role } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';
import { costOf } from './eventModal';

function blockText(c: Cond): string {
  if ('built' in c) return t('fest.needs.built', { what: t(`building.${c.built}.name`) });
  if ('season' in c) return t('fest.needs.season', { what: c.season.map((n) => t(`season.${n}`).toLowerCase()).join(', ') });
  if ('wise' in c) return t('fest.needs.wise');
  if ('alive' in c) return t('fest.needs.alive', { what: NOTABLES[c.alive as Exclude<Role, 'chief'>]?.name ?? '' });
  return t('fest.needs.minDay');
}

/** The feasts and ceremonies the chief can organise: price, effects and delay shown before choosing. */
export function mountFestivals(ctx: UiContext) {
  let signature = '';
  const body = h('div', { class: 'dip fest' });

  const status = (s: GameState, def: EventDef) => {
    const block = festivalBlock(s, def);
    if (block) return blockText(block);
    const wait = festivalWait(s, def);
    return wait ? t('fest.wait', { n: wait }) : t('fest.now');
  };
  const open = (s: GameState, def: EventDef) => !s.events.pending && !festivalBlock(s, def) && !festivalWait(s, def);

  function card(s: GameState, def: EventDef): HTMLElement {
    const free = open(s, def);
    return h('section', { class: 'card festival', 'data-festival': def.id },
      h('h3', {}, t(`event.${def.id}.title`)),
      h('p', { class: 'note' }, t(`fest.${def.id}.desc`)),
      h('p', { class: free ? 'status ok' : 'status' }, status(s, def)),
      h('div', { class: 'actions' }, ...def.choices.map((c) => {
        const ok = free && choiceAllowed(s, def, c);
        return h('button', {
          class: 'btn ghost', 'data-choice': c.id, 'aria-disabled': String(!ok),
          onclick: () => {
            const st = ctx.getState();
            const r = ctx.withRng((rng) => organise(st, rng, def.id, c.id));
            if (!r.ok) ctx.toast(r.reason === 'busy' ? t('fest.busy') : r.reason === 'cost' ? t('fest.reason.cost') : status(st, def));
            ctx.onStateChanged(); // the event window opens with what happened
          },
        }, h('span', {}, t(`event.${def.id}.choice.${c.id}`)), ' ', costOf(c.effects));
      })));
  }

  const sig = (s: GameState) => JSON.stringify([!!s.events.pending, FESTIVALS.map((f) => [status(s, f), f.choices.map((c) => choiceAllowed(s, f, c))])]);
  function render(s: GameState) {
    body.replaceChildren(h('p', { class: 'note' }, t('fest.intro')), ...FESTIVALS.map((f) => card(s, f)));
    signature = sig(s);
  }
  return {
    open() { render(ctx.getState()); ctx.panel.open('festivals', t('ui.festivals'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'festivals' && !ctx.panel.busy() && sig(s) !== signature) render(s); },
  };
}
