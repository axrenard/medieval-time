import type { GameState } from './types';

const built = (s: GameState, type: string) => s.buildings.filter((b) => b.built && b.type === type).length;

/** The hamlet's first steps, told by Ermengarde. */
export const TUTORIAL: { id: string; done(s: GameState): boolean }[] = [
  { id: 'hut', done: (s) => built(s, 'hut') >= 3 },
  { id: 'woodcutters', done: (s) => s.villagers.filter((v) => v.job === 'woodcutter').length >= 2 },
  { id: 'field', done: (s) => built(s, 'field') >= 1 },
  { id: 'storehouse', done: (s) => built(s, 'storehouse') >= 1 },
  { id: 'envoy', done: (s) => !!s.flags.envoyMet },
  { id: 'winter', done: (s) => !!s.flags.firstWinter },
];

export const tutorialDone = (s: GameState) => s.tutorial.skipped || s.tutorial.step >= TUTORIAL.length;

export function tutorialStep(s: GameState): void {
  if (s.tutorial.skipped) return;
  while (s.tutorial.step < TUTORIAL.length && TUTORIAL[s.tutorial.step].done(s)) s.tutorial.step++;
}
