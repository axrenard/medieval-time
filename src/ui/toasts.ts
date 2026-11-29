import { t } from '../i18n/t';
import type { Alert, GameState } from '../sim/types';
import { h } from './dom';

const MAX_VISIBLE = 3;
const DURATION_MS = 5000;

/** Short messages for the simulation's alerts. Alerts stay in the state (the sim needs them); we remember which ones we showed. */
export function mountToasts(root: HTMLElement) {
  const box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  root.append(box);
  const shown = new WeakSet<Alert>();
  let first = true; // the alerts already in a loaded game are old news

  function push(message: string) {
    const el = h('div', { class: 'toast frame' }, message);
    box.append(el);
    while (box.children.length > MAX_VISIBLE) box.firstElementChild!.remove();
    setTimeout(() => el.remove(), DURATION_MS);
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
        push(t(a.key, params));
      }
    },
  };
}
