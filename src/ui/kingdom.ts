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
import { campaignForce, campaignOf, enemyForce, startCampaign, WAR, warParty, warReady, type WarParty } from '../sim/war';
import { ARMY, hasArsenal } from '../sim/army';
import { byRole } from '../sim/people';
import { freeSites, villageAt, villagesOf } from '../sim/domain';
import { dayOf } from '../sim/calendar';
import { councilAllows } from './vote';
import { hanseRealm } from '../sim/hanse';

/** "Royaume de Lotharingie", "Royaume d’Aragonne". */
export const foreignLabel = (name: string) => t(/^[AEIOUYÉÈ]/i.test(name) ? 'kingdom.foreign.vowel' : 'kingdom.foreign', { name });

/** The realm of the league's coastal town, out of the map: another than the one beyond the fort's frontier. */
export const hanseRealmLabel = (s: GameState) => foreignLabel(hanseRealm(s));

export function mountKingdom(ctx: UiContext) {
  let shown: { kind: 'town'; town: TownKind } | { kind: 'site'; site: number } | { kind: 'hanse'; which: 'island' | 'foreign' } | null = null;
  let signature = '';
  /** The men chosen for each town's campaign, until it leaves (Axel, 02/12). */
  const parties: Partial<Record<TownKind, WarParty>> = {};

  const row = (k: string, v: string) => [h('dt', {}, k), h('dd', {}, v)];

  // a town's card in tabs, so a phone does not scroll from the town to the war (Axel's phone review, 02/12)
  let townTab: 'info' | 'caravan' | 'war' = 'info';
  function townCard(s: GameState, kind: TownKind): HTMLElement {
    const town = townOf(s, kind), base = TOWNS[kind];
    const rel = t(`relation.${relationLabel(townRelation(s, town))}`);
    const ratio = town.strength / Math.max(1, ourStrength(s));
    const might = t(ratio < 0.7 ? 'dip.strength.weak' : ratio > 1.3 ? 'dip.strength.strong' : 'dip.strength.even');
    const far = t('town.road', { n: base.roadDays }) + (base.riverDays ? ` · ${t('town.river', { n: base.riverDays })}` : '');
    const tabs = h('div', { class: 'town-tabs', role: 'tablist' }, ...(['info', 'caravan', 'war'] as const).map((k) =>
      h('button', { class: 'btn ghost', role: 'tab', 'data-town-tab': k, 'aria-selected': String(townTab === k), onclick: () => { townTab = k; render(ctx.getState()); } }, t(`town.tab.${k}`))));
    const info = () => [
      h('p', {}, t(`town.desc.${kind}`, { lord: s.lord.name, foreign: foreignLabel(s.kingdom!.foreign) })),
      h('dl', { class: 'stats' },
        ...row(t('town.relation'), kind === 'capital' ? t('town.king', { lord: s.lord.name, label: rel }) : rel),
        ...row(t('dip.strength'), might),
        ...row(t('town.status'), t(`town.status.${town.status}`)),
        ...row(t('town.distance'), far))];
    return h('div', { class: 'town', 'data-town': kind },
      h('p', { class: 'kind' }, t(`town.kind.${kind}`)),
      tabs,
      ...(townTab === 'caravan' ? [caravanSection(ctx, s, kind, () => render(ctx.getState()))] : townTab === 'war' ? [warSection(s, kind)] : info()));
  }

  /** War on that town: where the army is, what it pays us, the captain's estimate, the campaign. */
  function warSection(s: GameState, kind: TownKind): HTMLElement {
    const town = townOf(s, kind), c = campaignOf(s), d = dayOf(s.tick);
    const lines: HTMLElement[] = [h('h3', {}, t('war.title'))];
    if (town.status !== 'free') lines.push(h('p', { class: 'note' }, t(`war.status.${town.status}`, { gold: Math.round((WAR.tribute[town.status as 'tribute' | 'dominated'] ?? 0) * (town.tributeK ?? 1)) })));
    // its grudge (M3): it will rise if held down too long without a new conquest
    if (town.status !== 'free' && town.resent) lines.push(h('p', { class: 'note', 'data-resent': String(town.resent) }, t(`war.resent.${Math.min(2, town.resent)}`, { n: WAR.revoltYears[Math.min(2, town.resent)] })));
    if (c?.town === kind) lines.push(h('p', { class: 'note enroute' }, c.stage === 'march' ? t('war.march', { n: Math.max(0, c.arrive - d) }) : t('war.field')));
    if (!hasArsenal(s)) return h('section', { class: 'war' }, ...lines, h('p', { class: 'note' }, t('army.arsenal.no')));
    if (town.status === 'dominated' || c) return h('section', { class: 'war' }, ...lines);
    // how many soldiers and guards march; the others stay to defend the town
    const p = (parties[kind] = warParty(s, parties[kind])), r = warReady(s);
    const step = (k: keyof WarParty, by: number) => () => {
      const floor = k === 'soldiers' ? Math.min(ARMY.war.minSoldiers, r.soldiers) : 0;
      parties[kind] = warParty(ctx.getState(), { ...p, [k]: Math.max(floor, p[k] + by) });
      render(ctx.getState());
    };
    const stepper = (k: keyof WarParty) => h('div', { class: 'row' }, h('span', {}, t(`war.send.${k}`)),
      h('span', { class: 'stepper', [`data-send-${k}`]: '' },
        h('button', { class: 'btn ghost', 'aria-label': t(`war.less.${k}`), 'aria-disabled': String(p[k] <= (k === 'soldiers' ? Math.min(ARMY.war.minSoldiers, r.soldiers) : 0)), 'data-less': '', onclick: step(k, -1) }, '−'),
        h('span', { class: 'n' }, String(p[k])),
        h('button', { class: 'btn ghost', 'aria-label': t(`war.more.${k}`), 'aria-disabled': String(p[k] >= r[k]), 'data-more': '', onclick: step(k, 1) }, '+')));
    lines.push(stepper('soldiers'));
    if (r.guards) lines.push(stepper('guards'));
    lines.push(h('p', { class: 'note', 'data-home-guard': '' }, t('war.stay', { soldiers: r.soldiers - p.soldiers, guards: r.guards - p.guards })));
    const ours = Math.round(campaignForce(s, p)), theirs = Math.round(enemyForce(s, kind)), ratio = ours / Math.max(1, theirs);
    const odds = t(ratio > 1.3 ? 'war.odds.good' : ratio < 0.8 ? 'war.odds.bad' : 'war.odds.even');
    const captain = byRole(s, 'captain');
    lines.push(h('p', { class: 'note' }, captain ? t('war.estimate.captain', { name: captain.name, ours, theirs, odds }) : t('war.estimate', { ours, theirs })));
    if (kind === 'capital') lines.push(h('p', { class: 'note' }, t('war.capital')));
    const go = async () => {
      if (!(await ctx.confirm(t(kind === 'capital' ? 'war.confirm.capital' : 'war.confirm', { town: town.name, lord: s.lord.name, ...p }), t('war.go'), true))) return;
      if (!(await councilAllows(ctx, 'campaign'))) return;
      const res = startCampaign(ctx.getState(), kind, parties[kind]);
      if (res.ok) delete parties[kind];
      ctx.toast(res.ok ? t('war.started') : t(`war.reason.${res.reason}`));
      ctx.onStateChanged();
      render(ctx.getState());
    };
    lines.push(h('div', { class: 'actions' }, h('button', { class: 'btn danger', 'data-war': kind, onclick: go }, t('war.go'))));
    return h('section', { class: 'war' }, ...lines);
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
    else if (shown.kind === 'hanse') {
      // a far town of the league (M5): seen, not yet traded with
      const name = s.kingdom.hanse?.[shown.which] ?? '';
      ctx.panel.open('kingdom:town', name, h('div', { class: 'town', 'data-hanse': shown.which },
        h('p', { class: 'kind' }, t('kingdom.hanse.kind')),
        h('p', {}, t(`kingdom.hanse.${shown.which}`, { realm: hanseRealmLabel(s) }))));
    } else {
      ctx.panel.open('kingdom:site', villageAt(s, shown.site)?.name ?? t('site.free'), siteCard(s, shown.site));
    }
  }
  const sig = (s: GameState) => JSON.stringify([shown, s.kingdom?.towns, s.lord.relation, ourStrength(s), villagesOf(s), freeSites(s), caravansOf(s), Math.floor(s.tick / 30), s.kingdom?.campaign, hasArsenal(s)]);

  return {
    showTown(kind: TownKind) { shown = { kind: 'town', town: kind }; const s = ctx.getState(); signature = sig(s); render(s); },
    showSite(i: number) { shown = { kind: 'site', site: i }; const s = ctx.getState(); signature = sig(s); render(s); },
    showHanse(which: 'island' | 'foreign') { shown = { kind: 'hanse', which }; const s = ctx.getState(); signature = sig(s); render(s); },
    update(s: GameState) {
      const open = ctx.panel.current();
      if (open !== 'kingdom:town' && open !== 'kingdom:site') { shown = null; return; }
      if (document.activeElement?.tagName === 'SELECT') return; // a list open in the card: not now
      const now = sig(s);
      if (now !== signature) { signature = now; render(s); }
    },
  };
}
