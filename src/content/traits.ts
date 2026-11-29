import type { Trait } from '../sim/types';

export const TRAITS: readonly Trait[] = ['pious', 'hothead', 'generous', 'spiteful', 'curious', 'fearful'];
/** Traits that cannot be combined. */
export const OPPOSED: [Trait, Trait][] = [['hothead', 'fearful'], ['generous', 'spiteful']];
