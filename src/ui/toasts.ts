import { t } from '../i18n/t';
import type { Alert, GameState } from '../sim/types';
import { h } from './dom';
import { icon } from './icons';

const MAX_VISIBLE = 3;
const DURATION_MS = 5000;
const ACH_DURATION_MS = 7000;
/** where each spark lands, from the medal's centre */
const SPARKS = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * 2 * Math.PI, r = i % 2 ? 26 : 38;
  return [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)];
});

/** Short messages for the simulation's alerts. Alerts stay in the state (the sim needs them); we remember which ones we showed. */
export function mountToasts(root: HTMLElement) {
  const box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  root.append(box);
  const shown = new WeakSet<Alert>();
  let first = true; // the alerts already in a loaded game are old news

  /** kind 'ach': an achievement won, with a golden medal, a shine and sparks flying from the medal. */
  function push(message: string, kind?: 'ach') {
    const el = kind === 'ach'
      ? h('div', { class: 'toast frame ach-toast' },
        h('span', { class: 'medal', 'aria-hidden': 'true' }, icon('trophy'),
          ...SPARKS.map(([x, y], i) => h('i', { class: 'spark', style: `--x:${x}px;--y:${y}px;--d:${i * 40}ms` }))),
        h('span', {}, message))
      : h('div', { class: 'toast frame' }, message);
    box.append(el);
    while (box.children.length > MAX_VISIBLE) box.firstElementChild!.remove();
    setTimeout(() => el.remove(), kind === 'ach' ? ACH_DURATION_MS : DURATION_MS);
  }

  return {
    push,
    update(s: GameState) {
      if (first) { first = false; s.alerts.forEach((a) => shown.add(a)); return; }
      for (const a of s.alerts) {
        if (shown.has(a)) continue;
        shown.add(a);
        const params = { ...a.params };
        if (typeof params.building === 'string') params.building = t(`building.${params.building}.name`);
        if (typeof params.res === 'string') params.res = t(`res.${params.res}`).toLowerCase();
        push(t(a.key, params));
      }
    },
  };
}
