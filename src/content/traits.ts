import type { Trait } from '../sim/types';

export const TRAITS: readonly Trait[] = ['hardworking', 'lazy', 'pious', 'hothead', 'generous', 'spiteful', 'curious', 'fearful'];
/** Traits that cannot be combined. */
export const OPPOSED: [Trait, Trait][] = [['hardworking', 'lazy'], ['hothead', 'fearful'], ['generous', 'spiteful']];
