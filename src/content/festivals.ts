import type { EventDef } from './eventTypes';

/**
 * What the chief can organise (the Fêtes panel): never drawn at random, each with its own delay.
 * Organising one opens its window with the chosen variant already played out.
 */
export const FESTIVALS: EventDef[] = [
  {
    id: 'mass', forced: true, weight: 0, cooldown: 8, when: [{ built: 'chapel' }],
    choices: [
      { id: 'simple', effects: [{ mood: 6 }] },
      {
        id: 'solemn', requires: [{ res: 'gold', gte: 10 }],
        effects: [{ res: 'gold', add: -10 }, { mood: 10 }, { moodOf: 'friar', add: 10 }, { cure: 1 },
          { when: [{ lordTemper: 'pious' }], then: [{ relation: 'lord', add: 5 }] }],
      },
    ],
  },
  {
    id: 'feast', forced: true, weight: 0, cooldown: 16, when: [], neighbor: 'random',
    choices: [
      { id: 'modest', requires: [{ res: 'food', gte: 20 }], effects: [{ res: 'food', add: -20 }, { mood: 6 }, { buff: 'feast', days: 8 }] },
      {
        // a great feast brings in the neighbours: for villages only
        id: 'grand', requires: [{ rank: 'village' }, { res: 'food', gte: 40 }, { res: 'gold', gte: 10 }],
        effects: [{ res: 'food', add: -40 }, { res: 'gold', add: -10 }, { mood: 12 }, { buff: 'feast', days: 8 }, { relation: 'neighbor', add: 8 },
          // a few young people of the neighbourhood may stay, if there are beds for them
          { when: [{ freeBeds: 2 }], then: [{ chance: 0.5, then: [{ arrive: 2 }] }] }],
        chronicle: true,
      },
    ],
  },
  {
    id: 'vigil', forced: true, weight: 0, cooldown: 8, when: [{ season: [3] }, { alive: 'elder' }],
    choices: [{ id: 'tales', requires: [{ res: 'wood', gte: 10 }], effects: [{ res: 'wood', add: -10 }, { mood: 5 }, { moodOf: 'elder', add: 10 }] }],
  },
  {
    id: 'rogations', forced: true, weight: 0, cooldown: 32, when: [{ season: [0] }, { built: 'field' }],
    choices: [{ id: 'procession', requires: [{ res: 'gold', gte: 5 }], effects: [{ res: 'gold', add: -5 }, { mood: 3 }, { buff: 'blessedFields', days: 32 }] }],
  },
  {
    id: 'banquet', forced: true, weight: 0, cooldown: 32, when: [{ minDay: 12 }],
    choices: [{ id: 'host', requires: [{ res: 'food', gte: 30 }, { res: 'gold', gte: 15 }], effects: [{ res: 'food', add: -30 }, { res: 'gold', add: -15 }, { relation: 'lord', add: 15 }], chronicle: true }],
  },
];
