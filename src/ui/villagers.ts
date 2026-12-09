import { BUILDINGS } from '../content/buildings';
import { t } from '../i18n/t';
import { HOUSE_COST, MANOR_COST, TOWNHOUSE_COST, WAREHOUSE_COST } from '../content/balance';
import { demolish, workOf, upgradeHouse, upgradeHut, upgradeStorehouse, upgradeTownhouse } from '../sim/build';
import { LAYERS, layerBeds, layerCounts } from '../sim/layers';
import { ageYears, dayOf } from '../sim/calendar';
import { occupancy } from '../sim/grid';
import { ADULT_AGE, assignWorkers, cutOffNow } from '../sim/jobs';
import { byRole, chief, isFamily } from '../sim/people';
import { rebuild, rebuildCost } from '../sim/ruins';
import { relayReached } from '../sim/road';
import { atLeast, type GameState, type Villager } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';
import { moodWord } from './hud';
import { buildingInfo } from './buildingInfo';
import { costNodes } from './icons';

/** A role's name: the chief of a bourg is its lord. */
export const roleName = (v: Villager, s: GameState) =>
  t(v.role === 'chief' && atLeast(s.rank, 'bourg') ? 'role.chief.lord' : v.role === 'healer' && s.flags.healer ? (byRole(s, 'elder') ? 'role.healer.apprentice' : 'role.healer.healer') : `role.${v.role}`);
const jobLabel = (v: Villager, s: GameState) =>
  v.role === 'chief' || v.role === 'priest' ? roleName(v, s)
    : ageYears(v.birthDay, dayOf(s.tick)) < ADULT_AGE ? t('ui.villager.child') : t(`job.one.${v.job ?? 'idle'}`);

function dl(rows: [string, string][]) {
  return h('dl', {}, ...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
}

/**
 * A view: its signature (cheap), its title, and its body (built only when the signature changes).
 * `live` is a line updated in place (a site's progress) without redrawing the buttons under the pointer.
 */
type View = { sig: string; title: string; body: () => HTMLElement; live?: string };

/** Villager list, villager cards and building cards. */
export function mountVillagers(ctx: UiContext) {
  let signature = '';
  let render: (() => View) | null = null;

  const show = (id: string, r: () => View) => {
    render = r;
    const out = r();
    signature = out.sig;
    ctx.panel.open(id, out.title, out.body());
  };

  /** After a demolition: homes and trades are settled at once, not on the next day. */
  const afterDemolish = () => {
    const s = ctx.getState();
    assignWorkers(s, occupancy(s));
    ctx.onStateChanged();
    ctx.panel.close();
  };

  function villagerCard(id: number) {
    return (): View => {
      const s = ctx.getState();
      const v = s.villagers.find((x) => x.id === id);
      if (!v) return { sig: 'gone', title: t('ui.villagers'), body: () => h('p', {}, t('ui.none')) };
      const home = s.buildings.find((b) => b.id === v.home);
      const rows: [string, string][] = [
        ...(v.role ? [[t('ui.villager.role'), roleName(v, ctx.getState())] as [string, string]] : []),
        [t('ui.villager.age'), t('ui.villager.years', { n: ageYears(v.birthDay, dayOf(s.tick)) })],
        ...(v.traits.length ? [[t('ui.villager.traits'), v.traits.map((tr) => t(`trait.${tr}`)).join(', ')] as [string, string]] : []),
        [t('ui.villager.job'), jobLabel(v, s)],
        [t('ui.villager.mood'), moodWord(v.happiness)],
        [t('ui.villager.health'), v.sick ? t('ui.villager.sick') : t('ui.villager.healthy')],
        [t('ui.villager.home'), home ? t(`building.${home.type}.name`) : t('ui.villager.homeless')],
      ];
      return { sig: JSON.stringify(rows), title: v.name, body: () => h('div', { class: 'card' }, dl(rows)) };
    };
  }

  function buildingCard(id: number) {
    return (): View => {
      const s = ctx.getState();
      const b = s.buildings.find((x) => x.id === id);
      if (!b) return { sig: 'gone', title: '', body: () => h('p', {}, '') };
      const def = BUILDINGS[b.type];
      const names = (list: Villager[]) => list.map((v) => v.name).join(', ') || t('ui.none');
      const site = !b.ruined && !b.built;
      const state = b.ruined ? t('ui.building.ruined') : b.built ? t('ui.building.built') : t('ui.building.site', { pct: Math.floor((b.progress / workOf(b)) * 100) });
      const rows: [string, string][] = [[t('ui.building.state'), state]];
      if (def.job) rows.push([t('ui.building.workers'), `${names(s.villagers.filter((v) => v.work === b.id))} (${s.villagers.filter((v) => v.work === b.id).length}/${def.slots})`]);
      if (def.housing) rows.push([t('ui.building.residents'), names(s.villagers.filter((v) => v.home === b.id))]);
      // its numbers at work: production, beds, room, what it gives everyone
      rows.push(...buildingInfo(s, b));
      // the progress of a site changes all the time: it is not part of the signature, it is updated in place
      // nobody can walk there any more, or out of it (Axel, 02/12)
      const cut = cutOffNow(s).has(b.id);
      const sig = JSON.stringify([site ? 'site' : state, ...rows.slice(1), cut]);
      const body = () => {
        const list = dl(rows);
        list.querySelector('dd')?.setAttribute('data-live', '');
        const card = h('div', { class: 'card' }, h('p', { class: 'note' }, t(`building.${b.type}.desc`)), list);
        if (cut) card.prepend(h('p', { class: 'note warn', 'data-cut': '' }, t(def.housing ? 'ui.building.walledIn' : 'ui.building.cutOff')));
        if (b.type === 'relay' && b.ruined) {
          // the old relay: raised again once the village's land reaches it
          const reached = relayReached(ctx.getState());
          card.append(h('p', { class: 'note' }, t(reached ? 'relay.reached' : 'relay.far')), h('div', { class: 'actions' },
            h('button', { class: 'btn', 'data-action': 'rebuild', 'aria-disabled': String(!reached), onclick: () => { if (rebuild(ctx.getState(), b.id)) { assignWorkers(ctx.getState(), occupancy(ctx.getState())); ctx.onStateChanged(); ctx.panel.close(); } else ctx.toast(t(reached ? 'place.reason.cost' : 'relay.far')); } }, t('relay.rebuild'), ' ', costNodes(rebuildCost(ctx.getState(), b)))));
        } else if (b.ruined) {
          card.append(h('div', { class: 'actions' },
            h('button', { class: 'btn', onclick: () => { if (rebuild(ctx.getState(), b.id)) { assignWorkers(ctx.getState(), occupancy(ctx.getState())); ctx.onStateChanged(); ctx.panel.close(); } else ctx.toast(t('place.reason.cost')); } }, t('ui.building.rebuild'), ' ', costNodes(rebuildCost(ctx.getState(), b))),
            // the palisade's gate is never cleared away: it is raised again
            b.type === 'gate' ? '' : h('button', {
              class: 'btn danger',
              onclick: async () => {
                if (!(await ctx.confirm(t('ui.building.clearConfirm'), t('ui.building.clear'), true))) return;
                demolish(ctx.getState(), b.id);
                afterDemolish();
              },
            }, t('ui.building.clear'))));
        } else if (b.type !== 'council' && b.type !== 'relay' && b.type !== 'gate' && !def.mark && !b.graves) {
          // a village's hut can become a house (cloth and beer in store)
          if (b.type === 'hut' && b.built && ctx.getState().rank !== 'hamlet')
            card.append(h('div', { class: 'actions' }, h('button', {
              class: 'btn', 'data-upgrade': '',
              onclick: () => {
                const r = upgradeHut(ctx.getState(), b.id);
                ctx.toast(r.ok ? t('ui.building.upgraded') : t(`ui.building.upgrade.${r.reason}`));
                if (r.ok) { ctx.onStateChanged(); ctx.panel.close(); }
              },
            }, t('ui.building.upgrade', HOUSE_COST))));
          // a bourg's house can become a burgher's stone house (cloth, beer and bread in store)
          if (b.type === 'house' && b.built && atLeast(ctx.getState().rank, 'bourg'))
            card.append(h('div', { class: 'actions' }, h('button', {
              class: 'btn', 'data-upgrade': 'townhouse',
              onclick: () => {
                const r = upgradeHouse(ctx.getState(), b.id);
                ctx.toast(r.ok ? t('ui.building.upgradedStone') : t(`ui.building.upgrade.${r.reason}`));
                if (r.ok) { ctx.onStateChanged(); ctx.panel.close(); }
              },
            }, t('ui.building.upgradeStone', TOWNHOUSE_COST))));
          // a town's stone house can become a notables' hôtel (spices, paper and furs in store)
          if (b.type === 'townhouse' && b.built && atLeast(ctx.getState().rank, 'city'))
            card.append(h('div', { class: 'actions' }, h('button', {
              class: 'btn', 'data-upgrade': 'manor',
              onclick: () => {
                const r = upgradeTownhouse(ctx.getState(), b.id);
                ctx.toast(r.ok ? t('ui.building.upgradedManor') : t(r.reason === 'needs' ? 'ui.building.upgrade.luxury' : `ui.building.upgrade.${r.reason}`));
                if (r.ok) { ctx.onStateChanged(); ctx.panel.close(); }
              },
            }, t('ui.building.upgradeManor', MANOR_COST))));
          // a town's storehouse can become a great storehouse
          if (b.type === 'storehouse' && b.built && atLeast(ctx.getState().rank, 'city'))
            card.append(h('div', { class: 'actions' }, h('button', {
              class: 'btn', 'data-upgrade': 'warehouse',
              onclick: () => {
                const r = upgradeStorehouse(ctx.getState(), b.id);
                ctx.toast(r.ok ? t('ui.building.upgradedStore') : t(`ui.building.upgrade.${r.reason}`));
                if (r.ok) { ctx.onStateChanged(); ctx.panel.close(); }
              },
            }, t('ui.building.upgradeStore', { ...WAREHOUSE_COST, n: BUILDINGS.warehouse.storage ?? 0, was: BUILDINGS.storehouse.storage ?? 0 }))));
          card.append(h('div', { class: 'actions' }, h('button', {
            class: 'btn danger',
            onclick: async () => {
              const name = t(`building.${b.type}.name`);
              const [msg, ok] = b.built ? ['ui.building.demolishConfirm', 'ui.building.demolish'] : ['ui.building.cancelConfirm', 'ui.building.cancel'];
              if (!(await ctx.confirm(t(msg, { building: name }), t(ok), true))) return;
              demolish(ctx.getState(), b.id);
              afterDemolish();
            },
          }, t(b.built ? 'ui.building.demolish' : 'ui.building.cancel'))));
        }
        return card;
      };
      return { sig, title: t(`building.${b.type}.name`), body, live: state };
    };
  }

  let familyOnly = false;
  function listView(): View {
    const s = ctx.getState();
    const day = dayOf(s.tick);
    const sorted = [...s.villagers].filter((v) => !familyOnly || isFamily(s, v)).sort((a, b) => a.birthDay - b.birthDay);
    const head = chief(s);
    const counts = layerCounts(s), beds = layerBeds(s);
    const sig = `${familyOnly}|${head?.id}|${JSON.stringify([counts, beds, s.rank])}|` + sorted.map((v) => `${v.id}:${v.job}:${v.role}:${Math.floor(v.happiness / 20)}:${v.sick}`).join('|');
    const body = () => {
      const rows = sorted.map((v) => h('li', {}, h('button', { class: 'item', onclick: () => show(`villager:${v.id}`, villagerCard(v.id)) },
        h('span', { class: 'name' }, v.role && v.role !== 'chief' ? `${v.name}, ${roleName(v, ctx.getState())}` : v.name),
        h('span', { class: 'cost' }, t('ui.villager.years', { n: ageYears(v.birthDay, day) })),
        h('span', { class: 'sub' }, `${jobLabel(v, s)} · ${moodWord(v.happiness)}${v.sick ? ' · ' + t('ui.villager.sick') : ''}`))));
      const top = h('div', { class: 'actions' },
        h('p', { class: 'note' }, head ? t('ui.chief', { name: head.name, age: ageYears(head.birthDay, day) }) : t('ui.chief.none')),
        h('button', { class: 'btn ghost', 'data-action': 'family', onclick: () => { familyOnly = !familyOnly; show('villagers', listView); } },
          familyOnly ? t('ui.everyone') : t('ui.family')));
      // how many of each layer, and the beds of their homes (a layer shows once its homes can exist)
      const shown = LAYERS.filter((l) => l === 'peasant' || (l === 'artisan' ? s.rank !== 'hamlet' : atLeast(s.rank, 'bourg')) || counts[l] > 0);
      const recap = h('table', { class: 'stats', 'data-table': 'layers' },
        h('thead', {}, h('tr', {}, ...[t('layer.col.layer'), t('layer.col.people'), t('layer.col.beds'), t('layer.col.free')].map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, ...shown.map((l) => h('tr', { 'data-layer': l },
          h('th', { scope: 'row' }, t(`layer.${l}`)), h('td', {}, String(counts[l])), h('td', {}, String(beds[l].beds)),
          h('td', { class: beds[l].beds - beds[l].used <= 0 ? 'down' : '' }, String(Math.max(0, beds[l].beds - beds[l].used)))))));
      return h('div', {}, recap, h('p', { class: 'note' }, t('layer.help')), top, h('ul', { class: 'list' }, ...rows));
    };
    return { sig, title: familyOnly ? t('ui.family') : t('ui.villagers'), body };
  }

  return {
    openList: () => { familyOnly = false; show('villagers', listView); },
    showVillager: (id: number) => show(`villager:${id}`, villagerCard(id)),
    showBuilding: (id: number) => show(`building:${id}`, buildingCard(id)),
    update() {
      const cur = ctx.panel.current();
      if (!render || !cur || !(cur === 'villagers' || cur.startsWith('villager:') || cur.startsWith('building:'))) return;
      const out = render();
      if (out.sig === signature) {
        const live = out.live !== undefined ? document.querySelector('.panel [data-live]') : null;
        if (live) setText(live as HTMLElement, out.live!);
        return;
      }
      if (ctx.panel.busy()) return;
      signature = out.sig;
      ctx.panel.open(cur, out.title, out.body());
    },
  };
}
