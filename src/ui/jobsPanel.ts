import { BUILDINGS } from '../content/buildings';
import { t } from '../i18n/t';
import { dailyBalance } from '../sim/economy';
import { occupancy } from '../sim/grid';
import { assignWorkers, blockedPlaces, jobCapacity, setJobTarget, jobOpen, workforce } from '../sim/jobs';
import type { GameState, Job } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';
import { num } from './format';

/** The trades by group: once more than a handful are open, a row of chips shows one group at a time. */
export const JOB_GROUPS = {
  food: ['farmer', 'hunter', 'miller', 'baker', 'brewer'],
  materials: ['woodcutter', 'quarrier', 'miner', 'mason'],
  crafts: ['artisan', 'smith', 'shepherd', 'weaver', 'furrier', 'papermaker'],
  arms: ['guard', 'soldier'],
} satisfies Record<string, Job[]>;
type JobGroup = keyof typeof JOB_GROUPS;
const GROUPED_ABOVE = 6;

export function mountJobsPanel(ctx: UiContext) {
  const change = (job: Job, delta: number) => {
    const s = ctx.getState();
    setJobTarget(s, job, s.jobTargets[job] + delta);
    assignWorkers(s, occupancy(s));
    ctx.onStateChanged();
    refresh(s);
  };
  const groupOf = (job: Job) => (Object.keys(JOB_GROUPS) as JobGroup[]).find((g) => (JOB_GROUPS[g] as Job[]).includes(job))!;
  const rows = (Object.values(JOB_GROUPS).flat() as Job[]).map((job) => {
    // at work / asked for; beside, the places nobody can walk to (Axel, 02/12), not in the count
    const num = h('span', { 'data-count': job });
    const blocked = h('span', { class: 'blocked', 'data-blocked': job, title: t('ui.jobs.blocked.why'), hidden: true, onclick: () => ctx.toast(t('ui.jobs.blocked.why')) });
    const count = h('span', { class: 'count' }, num, blocked);
    const max = h('span', { class: 'note' });
    const label = t(`job.${job}`);
    const el = h('div', { class: 'job' },
      h('span', {}, h('span', { class: 'label' }, label), h('br'), max),
      h('button', { 'aria-label': `${label} −1`, 'data-job': job, 'data-delta': -1, onclick: () => change(job, -1) }, '−'),
      count,
      h('button', { 'aria-label': `${label} +1`, 'data-job': job, 'data-delta': 1, onclick: () => change(job, 1) }, '+'));
    return { job, group: groupOf(job), el, num, blocked, max };
  });
  // at the top: who has no trade, and who builds (adults without a trade, while there is a site)
  const idle = h('strong', { 'data-count': 'idle' }), builders = h('strong', { 'data-count': 'builder' });
  const top = h('div', { class: 'jobs-top' },
    h('div', {}, idle, h('span', {}, t('job.idle'))),
    h('div', {}, builders, h('span', {}, t('job.builder'))),
    h('p', { class: 'note' }, t('ui.jobs.builders')));
  let group: JobGroup = 'food';
  const chipLabels = new Map<JobGroup, HTMLElement>();
  const chips = h('nav', { class: 'chips', role: 'group', 'aria-label': t('ui.jobs') }, ...(Object.keys(JOB_GROUPS) as JobGroup[]).map((g) => {
    const n = h('span', { class: 'n' });
    chipLabels.set(g, n);
    return h('button', { class: 'chip-btn', 'data-jgroup': g, onclick: () => { group = g; refresh(ctx.getState()); } }, t(`jobs.group.${g}`), n);
  }));
  // what the two numbers between − and + are (revue ergonomie, 11/12)
  const legend = h('p', { class: 'note jobs-legend' }, t('ui.jobs.legend'));
  const body = h('div', { class: 'jobs' }, top, chips, legend, ...rows.map((r) => r.el), h('p', { class: 'note' }, t('ui.jobs.help')));

  const MAKES: Partial<Record<Job, string>> = { farmer: 'food', hunter: 'food', woodcutter: 'wood', quarrier: 'stone', artisan: 'tools', shepherd: 'wool', weaver: 'cloth', brewer: 'beer', miner: 'iron', smith: 'tools', baker: 'bread', mason: 'ashlar' };
  function refresh(s: GameState) {
    const { byJob } = dailyBalance(s);
    const open = rows.filter((r) => jobOpen(s, r.job));
    const grouped = open.length > GROUPED_ABOVE;
    if (grouped && !open.some((r) => r.group === group)) group = open[0].group;
    chips.hidden = !grouped;
    for (const [g, n] of chipLabels) {
      const mine = open.filter((r) => r.group === g);
      n.parentElement!.hidden = !mine.length;
      n.parentElement!.setAttribute('aria-pressed', String(g === group));
      setText(n, ` ${s.villagers.filter((v) => mine.some((r) => r.job === v.job)).length}`);
    }
    const idleNow = workforce(s).filter((v) => v.job === null || v.job === 'builder').length;
    for (const r of rows) {
      r.el.hidden = !jobOpen(s, r.job) || (grouped && r.group !== group);
      const assigned = s.villagers.filter((v) => v.job === r.job).length;
      setText(r.num, t('ui.jobs.count', { assigned, target: s.jobTargets[r.job] }));
      const shut = blockedPlaces(s, r.job), cap = jobCapacity(s, r.job) - shut;
      r.blocked.hidden = !shut;
      setText(r.blocked, t(shut === 1 ? 'ui.jobs.blocked.one' : 'ui.jobs.blocked', { n: shut }));
      const j = byJob[r.job], res = MAKES[r.job];
      const each = res && j?.workers ? ` · ${t('ui.jobs.each', { n: num(j.made / j.workers), res: t(`res.${res}`).toLowerCase() })}` : '';
      const where = Object.entries(BUILDINGS).find(([, d]) => d.job === r.job)?.[0];
      r.el.classList.toggle('none', cap + shut === 0);
      // asked for, hands free, and still short: those free cannot walk there (Axel, 02/12)
      const short = idleNow ? Math.min(s.jobTargets[r.job] - assigned, idleNow) : 0;
      r.max.classList.toggle('warn', short > 0);
      setText(r.max, cap + shut === 0 && where ? t('ui.jobs.build', { building: t(`building.${where}.name`) })
        : short > 0 ? t('ui.jobs.unreachable', { n: short }) : (Number.isFinite(cap) ? t('ui.jobs.max', { n: cap }) : t('ui.jobs.noMax')) + each);
    }
    setText(idle, String(workforce(s).filter((v) => v.job === null).length));
    setText(builders, String(s.villagers.filter((v) => v.job === 'builder').length));
  }
  return {
    open() { refresh(ctx.getState()); ctx.panel.open('jobs', t('ui.jobs'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'jobs') refresh(s); },
  };
}
