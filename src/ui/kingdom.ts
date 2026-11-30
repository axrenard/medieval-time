// The cards of the kingdom map: a town (what it is, how it feels toward us, how far), a village site.
import { t } from '../i18n/t';
import { TOWNS, townOf, townRelation } from '../sim/kingdom';
import { ourStrength, relationLabel } from '../sim/strength';
import type { GameState, TownKind } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';
import { foundButton, villageCard } from './domain';
import { caravanSection } from './caravan';
import { caravansOf } from '../sim/caravans';
import { freeSites, villageAt, villagesOf } from '../sim/domain';
import { dayOf } from '../sim/calendar';

/** "Royaume de Lotharingie", "Royaume d’Aragonne". */
export const foreignLabel = (name: string) => t(/^[AEIOUYÉÈ]/i.test(name) ? 'kingdom.foreign.vowel' : 'kingdom.foreign', { name });

export function mountKingdom(ctx: UiContext) {
  let shown: { kind: 'town'; town: TownKind } | { kind: 'site'; site: number } | null = null;
  let signature = '';

  const row = (k: string, v: string) => [h('dt', {}, k), h('dd', {}, v)];

  function townCard(s: GameState, kind: TownKind): HTMLElement {
    const town = townOf(s, kind), base = TOWNS[kind];
    const rel = t(`relation.${relationLabel(townRelation(s, town))}`);
    const ratio = town.strength / Math.max(1, ourStrength(s));
    const might = t(ratio < 0.7 ? 'dip.strength.weak' : ratio > 1.3 ? 'dip.strength.strong' : 'dip.strength.even');
    const far = t('town.road', { n: base.roadDays }) + (base.riverDays ? ` · ${t('town.river', { n: base.riverDays })}` : '');
    return h('div', { class: 'town', 'data-town': kind },
      h('p', { class: 'kind' }, t(`town.kind.${kind}`)),
      h('p', {}, t(`town.desc.${kind}`, { lord: s.lord.name, foreign: foreignLabel(s.kingdom!.foreign) })),
      h('dl', { class: 'stats' },
        ...row(t('town.relation'), kind === 'capital' ? t('town.king', { lord: s.lord.name, label: rel }) : rel),
        ...row(t('dip.strength'), might),
        ...row(t('town.status'), t(`town.status.${town.status}`)),
        ...row(t('town.distance'), far)),
      caravanSection(ctx, s, kind, () => render(ctx.getState())),
      h('p', { class: 'note' }, t('town.soon')));
  }

  function siteCard(s: GameState, i: number): HTMLElement {
    const v = villageAt(s, i), redraw = () => render(ctx.getState());
    if (v) return h('div', { class: 'site', 'data-site': String(i) }, h('p', { class: 'note' }, t('site.owned', { hamlet: s.hamletName })), villageCard(ctx, s, v, redraw));
    const lost = (s.kingdom?.lostSites?.[i] ?? 0) - dayOf(s.tick);
    if (!freeSites(s).includes(i)) return h('div', { class: 'site', 'data-site': String(i) }, h('p', {}, t('site.lost', { n: Math.max(0, lost) })));
    return h('div', { class: 'site', 'data-site': String(i) }, h('p', {}, t('site.free.text')), h('div', { class: 'actions' }, foundButton(ctx, s, i, redraw)));
  }

  function render(s: GameState) {
    if (!shown || !s.kingdom) return;
    if (shown.kind === 'town') ctx.panel.open('kingdom:town', townOf(s, shown.town).name, townCard(s, shown.town));
    else {
      ctx.panel.open('kingdom:site', villageAt(s, shown.site)?.name ?? t('site.free'), siteCard(s, shown.site));
    }
  }
  const sig = (s: GameState) => JSON.stringify([shown, s.kingdom?.towns, s.lord.relation, ourStrength(s), villagesOf(s), freeSites(s), caravansOf(s), Math.floor(s.tick / 30)]);

  return {
    showTown(kind: TownKind) { shown = { kind: 'town', town: kind }; const s = ctx.getState(); signature = sig(s); render(s); },
    showSite(i: number) { shown = { kind: 'site', site: i }; const s = ctx.getState(); signature = sig(s); render(s); },
    update(s: GameState) {
      const open = ctx.panel.current();
      if (open !== 'kingdom:town' && open !== 'kingdom:site') { shown = null; return; }
      if (document.activeElement?.tagName === 'SELECT') return; // a list open in the card: not now
      const now = sig(s);
      if (now !== signature) { signature = now; render(s); }
    },
  };
}
