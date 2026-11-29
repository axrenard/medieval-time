import { t } from '../i18n/t';
import { occupancy } from '../sim/grid';
import { assignWorkers, jobCapacity, JOBS, setJobTarget, workforce } from '../sim/jobs';
import type { GameState, Job } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';

export function mountJobsPanel(ctx: UiContext) {
  const change = (job: Job, delta: number) => {
    const s = ctx.getState();
    setJobTarget(s, job, s.jobTargets[job] + delta);
    assignWorkers(s, occupancy(s));
    ctx.onStateChanged();
    refresh(s);
  };
  const rows = JOBS.map((job) => {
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
  const idle = h('p', { class: 'note' });
  const body = h('div', {}, ...rows.map((r) => r.el), idle, h('p', { class: 'note' }, t('ui.jobs.help')));

  function refresh(s: GameState) {
    for (const r of rows) {
      const assigned = s.villagers.filter((v) => v.job === r.job).length;
      setText(r.count, t('ui.jobs.count', { assigned, target: s.jobTargets[r.job] }));
      const cap = jobCapacity(s, r.job);
      setText(r.max, Number.isFinite(cap) ? t('ui.jobs.max', { n: cap }) : t('ui.jobs.noMax'));
    }
    setText(idle, t('ui.idleAdults', { n: workforce(s).filter((v) => v.job === null).length }));
  }
  return {
    open() { refresh(ctx.getState()); ctx.panel.open('jobs', t('ui.jobs'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'jobs') refresh(s); },
  };
}
