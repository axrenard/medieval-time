import type { ChoiceDef, Effect, EventDef } from '../content/eventTypes';
import { EVENTS } from '../content/events';
import { t } from '../i18n/t';
import { choiceAllowed, choicesOf, textParams } from '../sim/events';
import { successionCandidates } from '../sim/succession';
import type { GameState, PendingEvent, Resource, Villager } from '../sim/types';
import { speakerOf } from './speaker';
import { roleName } from './villagers';
import type { UiContext } from './context';
import { h } from './dom';
import { costNodes } from './icons';

/** Obvious costs only (resources paid up front), never the far consequences. */
export function costOf(effects: Effect[]): HTMLElement {
  const paid: Partial<Record<Resource, number>> = {};
  for (const e of effects) if ('res' in e && e.add < 0) paid[e.res] = (paid[e.res] ?? 0) - e.add;
  return costNodes(paid, '−');
}

function whyNot(s: GameState, choice: ChoiceDef): string {
  const need = (choice.requires ?? []).find((r) => 'res' in r && r.gte !== undefined && s.res[r.res] < r.gte);
  if (need && 'res' in need) return t('ui.event.needs', { cost: `${need.gte} ${t(`res.${need.res}`).toLowerCase()}` });
  return t('ui.event.needsPerson');
}

function choiceLabel(s: GameState, def: EventDef, ev: PendingEvent, c: ChoiceDef): string {
  if (def.dynamic === 'succession') {
    const [kind, id] = c.id.split(':');
    const v = s.villagers.find((x) => x.id === Number(id));
    if (kind === 'regency') return t('event.succession.choice.regency', { name: v?.name ?? '' });
    const cand = successionCandidates(s).find((c) => c.id === Number(id));
    return t('event.succession.choice.cand', { name: v?.name ?? '', kind: t(`event.succession.kind.${cand?.kind ?? 'adult'}`) });
  }
  return t(`event.${def.id}.choice.${c.id}`, textParams(s, ev));
}

function resultKey(def: EventDef, ev: PendingEvent): string {
  const c = def.dynamic === 'succession' ? ev.choice!.split(':')[0] : ev.choice!;
  return `event.${def.id}.result.${c}${ev.outcome === 'else' ? '.else' : ''}`;
}

/**
 * The pending event, in a parchment window: the game is paused while it is open, any placement or
 * dialog is cancelled, and it cannot be dismissed without choosing.
 */
export function mountEventModal(root: HTMLElement, ctx: UiContext, portrait?: (s: GameState, v: Villager) => HTMLElement) {
  let shown: string | null = null; // `${id}:${choice}` currently drawn
  let modal: HTMLElement | null = null;

  function close() {
    modal?.remove();
    modal = null;
    shown = null;
  }

  function draw(s: GameState, ev: PendingEvent, def: EventDef) {
    ctx.cancelPlacement();
    ctx.panel.stash();
    root.querySelectorAll('.modal:not(.event)').forEach((m) => m.remove()); // an open confirmation gives way
    close();
    const params = ev.choice ? ev.params ?? textParams(s, ev) : textParams(s, ev);
    const text = t(`event.${def.id}.text`, params);
    // who speaks, beside their words, as they look in the village (Axel, 02/12)
    const who = speakerOf(s, text) ?? (ev.choice ? speakerOf(s, t(resultKey(def, ev), params)) : null);
    const face = who && portrait ? [h('figure', { class: 'speaker', 'data-speaker': who.name }, h('div', { class: 'medal' }, portrait(s, who)),
      h('figcaption', {}, h('strong', {}, who.name), who.role ? h('span', {}, roleName(who, s)) : ''))] : [];
    const box = h('div', { class: 'frame', role: 'document' },
      ...(def.moral ? [h('span', { class: 'moral' }, t('ui.event.moral'))] : []),
      h('h2', { id: 'event-title' }, t(`event.${def.id}.title`, params)),
      ...face,
      h('p', { class: 'text' }, text));
    if (ev.choice === null) {
      const list = h('div', { class: 'choices' });
      for (const c of choicesOf(s, def)) {
        const ok = choiceAllowed(s, def, c);
        list.append(h('button', {
          class: 'btn', 'data-choice': c.id, 'aria-disabled': String(!ok),
          onclick: () => { if (ok) ctx.chooseEvent(c.id); },
        }, h('span', {}, choiceLabel(s, def, ev, c)), costOf(c.effects)));
        if (!ok) list.append(h('p', { class: 'why' }, whyNot(s, c)));
      }
      box.append(list);
    } else {
      box.append(h('p', { class: 'result' }, t(resultKey(def, ev), params)),
        h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-action': 'continue', onclick: () => ctx.closeEvent() }, t('ui.event.continue'))));
    }
    modal = h('div', { class: 'modal event', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'event-title' }, box);
    root.append(modal);
    (modal.querySelector('button:not([aria-disabled="true"])') as HTMLButtonElement | null)?.focus();
  }

  return {
    update(s: GameState) {
      const ev = s.events.pending;
      const def = ev && EVENTS.find((d) => d.id === ev.id);
      if (!ev || !def) { if (modal) { close(); ctx.panel.unstash(); } return; }
      const key = `${ev.id}:${ev.choice}`;
      if (key !== shown) { draw(s, ev, def); shown = key; }
    },
    isOpen: () => modal !== null,
  };
}
