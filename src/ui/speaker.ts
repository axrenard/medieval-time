// Who speaks in an event (Axel, 02/12): the villager named last before the words in « » (or, when the words open the
// text, the first one named after them). The event's window shows them. Never the chief: the chief is the player.
import type { GameState, Villager } from '../sim/types';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function speakerOf(s: GameState, text: string): Villager | null {
  const open = text.indexOf('«');
  if (open < 0) return null;
  const opening = !text.slice(0, open).trim(), close = text.indexOf('»', open);
  let best: { v: Villager; at: number } | null = null;
  for (const v of [...s.villagers, ...s.away]) {
    if (v.role === 'chief' || !v.name) continue;
    // a whole name: Jean is not Jeanne
    for (const m of text.matchAll(new RegExp(`(^|[^\\p{L}])${escape(v.name)}(?!\\p{L})`, 'gu'))) {
      const at = m.index + m[1].length;
      if (opening ? at > close && (!best || at < best.at) : at < open && (!best || at > best.at)) best = { v, at };
    }
  }
  return best?.v ?? null;
}
