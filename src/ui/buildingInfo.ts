// The numbers of a building at work, for its card: what it makes and uses (one worker, and the whole building today),
// its beds and who sleeps there, its room for the stores, and what it gives everyone. The game's own numbers, nothing rounded up.
import { GUILD, HAPPY, HEAT_PER_HUT, LUXURY, MILL, SICKNESS } from '../content/balance';
import { BUILDINGS } from '../content/buildings';
import { t } from '../i18n/t';
import { ARMY, hasArsenal } from '../sim/army';
import { productivity, workerYield } from '../sim/economy';
import { layerOfHome, wantsBread, wantsGoods, wantsLuxury } from '../sim/layers';
import { MARKET } from '../sim/market';
import { ROAD } from '../sim/road';
import { borderLength } from '../sim/territory';
import type { Building, GameState, Resource } from '../sim/types';
import { num } from './format';

type Row = [string, string];
const pct = (x: number) => Math.round(x * 100);

/** « +4 bois · −2 laine » (what is made first); « rien » when nothing moves. */
function flow(f: Partial<Record<Resource, number>>, nothing: string): string {
  const parts = (Object.entries(f) as [Resource, number][]).filter(([, x]) => Math.abs(x) > 0.001).sort(([, a], [, b]) => b - a);
  return parts.length ? parts.map(([r, x]) => `${x > 0 ? '+' : '−'}${num(x)} ${t(`res.${r}`).toLowerCase()}`).join(' · ') : nothing;
}

/** What a building gives everyone, by its kind. */
const EFFECTS: Partial<Record<Building['type'], (s: GameState) => string>> = {
  chapel: () => t('binfo.mood', { n: HAPPY.chapel }),
  church: () => t('binfo.mood', { n: HAPPY.church }),
  prison: () => t('binfo.mood', { n: LUXURY.prison }),
  well: () => t('binfo.well', { n: HAPPY.well, pct: pct(1 - SICKNESS.wellX) }),
  cemetery: () => t('binfo.cemetery', { pct: pct(1 - HAPPY.cemeteryX) }),
  keep: () => t('binfo.strength', { n: LUXURY.keep }),
  arsenal: () => t('binfo.arsenal', { n: ARMY.arms, from: ARMY.soldier, to: ARMY.soldier + ARMY.arms }),
  guild: (s) => t('binfo.guild', { pct: pct(GUILD.bonus), n: Math.min(GUILD.max, s.buildings.filter((b) => b.type === 'guild' && b.built && !b.ruined).length), max: GUILD.max }),
  hall: () => t('binfo.hall', { buy: pct(MARKET.hall.buy - 1), was: pct(MARKET.buy - 1), sell: pct(1 - MARKET.hall.sell), wasSell: pct(1 - MARKET.sell) }),
  port: () => t('binfo.port', { n: pct(MARKET.step / 2), was: pct(MARKET.step) }),
  relay: () => t('binfo.relay', { gold: ROAD.innGold, pct: pct(ROAD.innWelcome - 1) }),
  gate: (s) => t(s.flags.wall ? 'binfo.gate.wall' : 'binfo.gate', { n: borderLength(s) }),
};

export function buildingInfo(s: GameState, b: Building): Row[] {
  if (!b.built || b.ruined) return [];
  const def = BUILDINGS[b.type], rows: Row[] = [];
  const workers = s.villagers.filter((v) => v.work === b.id);
  if (def.job) {
    const each = workerYield(s, def.job, b);
    if (Object.keys(each).length) {
      const all: Partial<Record<Resource, number>> = {};
      for (const v of workers) for (const [r, x] of Object.entries(each) as [Resource, number][]) all[r] = (all[r] ?? 0) + x * productivity(v, s);
      rows.push([t('binfo.perWorker'), flow(each, t('binfo.nothingNow'))]);
      rows.push([t('binfo.output'), workers.length ? flow(all, t('binfo.nothingNow')) : t('binfo.noWorker')]);
    }
    if (def.job === 'guard') rows.push([t('binfo.force'), t('binfo.guards', { n: 2 * workers.length })]);
    if (def.job === 'soldier') { const k = ARMY.soldier + (hasArsenal(s) ? ARMY.arms : 0); rows.push([t('binfo.force'), t('binfo.soldiers', { n: k * workers.length, k })]); }
    if (def.job === 'miller') rows.push([t('binfo.effect'), t(workers.length ? 'binfo.mill' : 'binfo.mill.idle', { pct: pct(MILL.bonus - 1), r: MILL.radius })]);
  }
  if (def.housing) {
    const layer = layerOfHome(s, b.type), people = s.villagers.filter((v) => v.home === b.id).length;
    rows.push([t('binfo.beds'), t('binfo.beds.value', { n: people, of: def.housing, layer: t(`layer.${layer}`) })]);
    const wants = [...(wantsGoods(layer) ? ['cloth', 'beer'] : []), ...(wantsBread(layer) ? ['bread'] : []), ...(wantsLuxury(layer) ? ['spice', 'paper', 'fur'] : [])];
    if (wants.length) rows.push([t('binfo.wants'), wants.map((r) => t(`res.${r}`).toLowerCase()).join(', ')]);
    if (people) rows.push([t('binfo.heat'), t('binfo.heat.value', { n: num(HEAT_PER_HUT) })]);
  }
  if (def.storage) rows.push([t('binfo.storage'), t('binfo.storage.value', { n: def.storage })]);
  const effect = EFFECTS[b.type];
  if (effect) rows.push([t('binfo.effect'), effect(s)]);
  return rows;
}
