import { dayOf } from './calendar';
import type { GameState } from './types';

/** A temporary bonus given by an event (fastBuild, tools, chiefRest). */
export const buffActive = (s: GameState, id: string) => s.buffs.some((b) => b.id === id && b.until > dayOf(s.tick));
