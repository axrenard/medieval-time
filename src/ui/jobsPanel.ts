import { BUILDINGS } from '../content/buildings';
import { t } from '../i18n/t';
import { dailyBalance } from '../sim/economy';
import { occupancy } from '../sim/grid';
import { assignWorkers, jobCapacity, setJobTarget, TRADES, VILLAGE_JOBS, workforce } from '../sim/jobs';
import type { GameState, Job } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';
import { num } from './format';

export function mountJobsPanel(ctx: UiContext) {
  const change = (job: Job, delta: number) => {
    const s = ctx.getState();
    setJobTarget(s, job, s.jobTargets[job] + delta);
    assignWorkers(s, occupancy(s));
    ctx.onStateChanged();
    refresh(s);
  };
  const rows = TRADES.map((job) => {
    const count = h('span', { class: 'count', 'data-count': job });
    const max = h('span', { class: 'note' });
    const label = t(`job.${job}`);
    const el = h('div', { class: 'job' },
      h('span', {}, h('span', { class: 'label' }, label), h('br'), max),
      h('button', { 'aria-label': `${label} −1`, 'data-job': job, 'data-delta': -1, onclick: () => change(job, -1) }, '−'),
      count,
      h('button', { 'aria-label': `${label} +1`, 'data-job': job, 'data-delta': 1, onclick: () => change(job, 1) }, '+'));
    return { job, el, count, max };
  });
  // builders: whoever has no trade, while there is a site (no buttons)
  const builders = h('span', { class: 'count', 'data-count': 'builder' });
  const builderRow = h('div', { class: 'job builders' },
    h('span', {}, h('span', { class: 'label' }, t('job.builder')), h('br'), h('span', { class: 'note' }, t('ui.jobs.builders'))),
    h('span'), builders, h('span'));
  const idle = h('p', { class: 'note' });
  const body = h('div', {}, ...rows.map((r) => r.el), builderRow, idle, h('p', { class: 'note' }, t('ui.jobs.help')));

  const MAKES: Partial<Record<Job, string>> = { farmer: 'food', hunter: 'food', woodcutter: 'wood', quarrier: 'stone', artisan: 'tools', shepherd: 'wool', weaver: 'cloth', brewer: 'beer', miner: 'iron', smith: 'tools' };
  function refresh(s: GameState) {
    const { byJob } = dailyBalance(s);
    for (const r of rows) {
      r.el.hidden = s.rank === 'hamlet' && VILLAGE_JOBS.includes(r.job);
      const assigned = s.villagers.filter((v) => v.job === r.job).length;
      setText(r.count, t('ui.jobs.count', { assigned, target: s.jobTargets[r.job] }));
      const cap = jobCapacity(s, r.job);
      const j = byJob[r.job], res = MAKES[r.job];
      const each = res && j?.workers ? ` · ${t('ui.jobs.each', { n: num(j.made / j.workers), res: t(`res.${res}`).toLowerCase() })}` : '';
      const where = Object.entries(BUILDINGS).find(([, d]) => d.job === r.job)?.[0];
      r.el.classList.toggle('none', cap === 0);
      setText(r.max, cap === 0 && where ? t('ui.jobs.build', { building: t(`building.${where}.name`) }) : (Number.isFinite(cap) ? t('ui.jobs.max', { n: cap }) : t('ui.jobs.noMax')) + each);
    }
    setText(builders, String(s.villagers.filter((v) => v.job === 'builder').length));
    setText(idle, t('ui.idleAdults', { n: workforce(s).filter((v) => v.job === null).length }));
  }
  return {
    open() { refresh(ctx.getState()); ctx.panel.open('jobs', t('ui.jobs'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'jobs') refresh(s); },
  };
}
