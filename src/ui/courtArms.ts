// A king's arms, small, beside their name at the court.
import { h } from './dom';

// shortcut: a plain badge until the arms editor (branch blason) lands; then drawn with armsSvg
export function armsBadge(_arms: unknown, size: number): HTMLElement {
  return h('span', { class: 'arms-badge', style: `width:${size}px;height:${size}px`, 'aria-hidden': 'true' });
}
