// A king's arms, small, beside their name at the court (arms from another game: checked before drawing).
import { cleanArms } from '../content/arms';
import { armsSvg } from './arms';
import { h } from './dom';

export function armsBadge(arms: unknown, size: number, rank?: string): HTMLElement {
  const a = cleanArms(arms);
  const el = h('span', { class: 'arms-badge', style: `width:${size}px;height:${size * 1.15}px`, 'aria-hidden': 'true' });
  if (a) el.append(armsSvg(a, { size, rank }));
  return el;
}
