// The town's army (Village page, tab Army): its soldiers, guards and village men, who is away, its strength, its arsenal.
import { t } from '../i18n/t';
import { ARMY, atWar, hasArsenal, soldiers, villageMen } from '../sim/army';
import { byRole } from '../sim/people';
import { ourStrength } from '../sim/strength';
import { atLeast, type GameState } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';
import type { Tab } from './panel';

export function mountArmy(ctx: UiContext) {
  const body = h('div', { class: 'army' });
  let signature = '';
  const figures = (s: GameState) => ({
    soldiers: soldiers(s).length, guards: s.villagers.filter((v) => v.job === 'guard').length, men: villageMen(s),
    war: atWar(s).length, escort: s.away.filter((v) => v.caravan !== undefined).length, strength: Math.round(ourStrength(s)),
    arsenal: hasArsenal(s), captain: byRole(s, 'captain')?.name ?? null, unarmed: !!s.today.unarmed,
    barracks: s.buildings.some((b) => b.type === 'barracks' && b.built),
  });
  const render = () => {
    const s = ctx.getState(), f = figures(s);
    signature = JSON.stringify(f);
    const row = (k: string, v: string | number, key: string) => [h('dt', {}, t(k)), h('dd', { 'data-army': key }, String(v))];
    body.replaceChildren(
      h('h3', {}, t('army.title')),
      h('dl', { class: 'stats' },
        ...row('army.soldiers', f.soldiers, 'soldiers'), ...row('army.guards', f.guards, 'guards'), ...row('army.men', f.men, 'men'),
        ...row('army.war', f.war, 'war'), ...row('army.escort', f.escort, 'escort'), ...row('army.strength', f.strength, 'strength')),
      ...(f.unarmed ? [h('p', { class: 'note warn' }, t('army.unarmed'))] : []),
      h('p', { class: 'note' }, t('army.help', { soldier: ARMY.soldier, arms: ARMY.soldier + ARMY.arms, unarmed: ARMY.unarmed, man: ARMY.villageMan, iron: ARMY.iron })),
      ...(f.barracks ? [] : [h('p', { class: 'note' }, t('army.noBarracks'))]),
      h('h3', {}, t('army.arsenal')),
      h('p', { class: 'note' }, f.arsenal ? t('army.arsenal.yes') : t('army.arsenal.no')),
      ...(f.captain ? [h('p', { class: 'note' }, t('army.captain', { name: f.captain }))] : []));
  };
  const open = () => { render(); ctx.panel.open('village:army', t('ui.village'), body); };
  const tab: Tab = { id: 'village:army', label: t('tab.army'), open, shown: () => atLeast(ctx.getState().rank, 'city') };
  return {
    tab, open,
    update(s: GameState) { if (ctx.panel.current() === 'village:army' && !ctx.panel.busy() && JSON.stringify(figures(s)) !== signature) render(); },
  };
}
