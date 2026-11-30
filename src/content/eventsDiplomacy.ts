import type { EventDef } from './eventTypes';

/** The lord, the neighbours, the land and the yoke. */
export const DIPLOMACY_EVENTS: EventDef[] = [
  {
    id: 'lord_envoy', when: [], weight: 0, forced: true,
    choices: [
      { id: 'welcome', requires: [{ res: 'food', gte: 10 }], effects: [{ res: 'food', add: -10 }, { relation: 'lord', add: 10 }, { flag: 'envoyMet', set: true }] },
      { id: 'sober', effects: [{ flag: 'envoyMet', set: true }] },
      { id: 'wait', effects: [{ relation: 'lord', add: -10 }, { flag: 'envoyMet', set: true }] },
    ],
  },
  {
    id: 'lord_tax', when: [], weight: 0, forced: true,
    choices: [
      { id: 'gold', effects: [{ tax: 'gold' }, { relation: 'lord', add: 5 }] },
      { id: 'food', effects: [{ tax: 'food' }] },
      {
        id: 'plead', // a fair lord listens, a greedy one does not
        effects: [{ when: [{ lordTemper: 'fair' }], then: [{ chance: 0.6, then: [{ tax: 'gold', share: 0.5 }, { relation: 'lord', add: -5 }], otherwise: [{ tax: 'gold' }, { relation: 'lord', add: -10 }] }], otherwise: [{ when: [{ lordTemper: 'pious' }], then: [{ chance: 0.5, then: [{ tax: 'gold', share: 0.5 }, { relation: 'lord', add: -5 }], otherwise: [{ tax: 'gold' }, { relation: 'lord', add: -10 }] }], otherwise: [{ when: [{ lordTemper: 'greedy' }], then: [{ chance: 0.2, then: [{ tax: 'gold', share: 0.5 }, { relation: 'lord', add: -5 }], otherwise: [{ tax: 'gold' }, { relation: 'lord', add: -10 }] }], otherwise: [{ chance: 0.35, then: [{ tax: 'gold', share: 0.5 }, { relation: 'lord', add: -5 }], otherwise: [{ tax: 'gold' }, { relation: 'lord', add: -10 }] }] }] }] }],
      },
      { id: 'refuse', effects: [{ relation: 'lord', add: -30 }], chronicle: true },
    ],
  },
  // a bourg pays the king in écus only: he wants no more grain from his lord of the bourg (Axel, 30/11)
  {
    id: 'royal_tax', when: [], weight: 0, forced: true,
    choices: [
      { id: 'gold', effects: [{ tax: 'gold' }, { relation: 'lord', add: 5 }] },
      {
        id: 'plead', // a fair lord listens, a greedy one does not
        effects: [{ when: [{ lordTemper: 'fair' }], then: [{ chance: 0.6, then: [{ tax: 'gold', share: 0.5 }, { relation: 'lord', add: -5 }], otherwise: [{ tax: 'gold' }, { relation: 'lord', add: -10 }] }], otherwise: [{ when: [{ lordTemper: 'pious' }], then: [{ chance: 0.5, then: [{ tax: 'gold', share: 0.5 }, { relation: 'lord', add: -5 }], otherwise: [{ tax: 'gold' }, { relation: 'lord', add: -10 }] }], otherwise: [{ when: [{ lordTemper: 'greedy' }], then: [{ chance: 0.2, then: [{ tax: 'gold', share: 0.5 }, { relation: 'lord', add: -5 }], otherwise: [{ tax: 'gold' }, { relation: 'lord', add: -10 }] }], otherwise: [{ chance: 0.35, then: [{ tax: 'gold', share: 0.5 }, { relation: 'lord', add: -5 }], otherwise: [{ tax: 'gold' }, { relation: 'lord', add: -10 }] }] }] }] }],
      },
      { id: 'refuse', effects: [{ relation: 'lord', add: -30 }], chronicle: true },
    ],
  },
  {
    id: 'lord_levy', when: [{ minDay: 40 }, { pop: { gte: 14 } }, { belowRank: 'city' }], weight: 2, cooldown: 96,
    choices: [
      { id: 'send', effects: [{ levy: 2 }, { relation: 'lord', add: 10 }] },
      { id: 'pay', requires: [{ res: 'gold', gte: 15 }], effects: [{ res: 'gold', add: -15 }] },
      { id: 'refuse', effects: [{ relation: 'lord', add: -25 }] },
    ],
  },
  {
    id: 'lord_decree', when: [{ minDay: 24 }], weight: 2, cooldown: 128,
    choices: [
      { id: 'obey', effects: [{ buff: 'huntBan', days: 32 }] },
      { id: 'poach', effects: [{ chance: 0.7, then: [], otherwise: [{ relation: 'lord', add: -20 }] }] },
    ],
  },
  {
    // families were living on the land just bought
    id: 'land_settlers', when: [], weight: 0, forced: true,
    choices: [
      { id: 'welcome', requires: [{ res: 'food', gte: 15 }], effects: [{ res: 'food', add: -15 }, { arrive: 3 }, { mood: 2 }], chronicle: true },
      { id: 'tenants', effects: [{ res: 'gold', add: 15 }, { mood: -1 }] },
      { id: 'away', effects: [{ mood: -4 }, { relation: 'lord', add: 3 }] },
    ],
  },
  {
    id: 'land_offer', when: [{ rank: 'village' }, { minDay: 32 }, { lordRelation: { gte: -15 } }], weight: 2, cooldown: 128,
    choices: [
      { id: 'buy', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { land: 40 }, { chance: 0.5, then: [{ later: 'land_settlers', days: 1 }] }] },
      { id: 'decline', effects: [] },
    ],
  },
  {
    // the hamlet is ready to be a village: the lord makes it official, for a fee
    id: 'lord_letter', when: [], weight: 0, forced: true,
    choices: [
      { id: 'pay', requires: [{ res: 'gold', gte: 10 }], effects: [{ res: 'gold', add: -10 }, { relation: 'lord', add: 5 }, { settle: 'priest' }, { promote: 'village' }], chronicle: true },
      { id: 'later', effects: [] },
    ],
  },
  {
    id: 'lord_punitive', when: [], weight: 0, forced: true,
    choices: [
      { id: 'submit', effects: [{ res: 'gold', add: -40 }, { relation: 'lord', set: -20 }], chronicle: true },
      {
        id: 'resist', chronicle: true,
        effects: [{ battle: 'lord', then: [{ relation: 'lord', add: -10 }], otherwise: [{ pillage: 2 }, { land: -20 }] }],
      },
    ],
  },
  {
    id: 'border_dispute', when: [{ minDay: 30 }], weight: 2, cooldown: 128, neighbor: 'random',
    choices: [
      { id: 'concede', effects: [{ land: -20 }, { relation: 'neighbor', add: 10 }] },
      { id: 'negotiate', effects: [{ chance: 0.5, then: [{ relation: 'neighbor', add: 5 }], otherwise: [{ relation: 'neighbor', add: -10 }] }] },
      { id: 'stand', effects: [{ battle: 'neighbor', then: [{ land: 20 }], otherwise: [{ land: -30 }, { relation: 'neighbor', add: -10 }] }] },
    ],
  },
  {
    id: 'neighbor_raid', when: [], weight: 2, cooldown: 96, neighbor: 'hostile',
    choices: [
      { id: 'pay', requires: [{ res: 'gold', gte: 20 }], effects: [{ res: 'gold', add: -20 }] },
      {
        id: 'defend',
        effects: [{ battle: 'neighbor', then: [{ relation: 'neighbor', add: -5 }], otherwise: [{ pillage: 1 }, { chance: 0.3, then: [{ vassal: true }] }] }],
      },
    ],
  },
  {
    id: 'neighbor_fair', when: [{ season: [1, 2] }], weight: 3, cooldown: 96, neighbor: 'friendly',
    choices: [
      { id: 'go', effects: [{ res: 'gold', add: 10 }, { relation: 'neighbor', add: 5 }, { mood: 4 }] },
      { id: 'stay', effects: [] },
    ],
  },
  {
    id: 'ally_call', when: [], weight: 2, cooldown: 96, neighbor: 'ally',
    choices: [
      { id: 'send', effects: [{ levy: 2 }, { relation: 'neighbor', add: 20 }] },
      { id: 'refuse', effects: [{ ally: false }, { relation: 'neighbor', add: -30 }] },
    ],
  },
  {
    id: 'wedding_offer', when: [], weight: 2, cooldown: 160, neighbor: 'friendly',
    choices: [
      { id: 'accept', effects: [{ arrive: 1 }, { relation: 'neighbor', add: 20 }, { landFromNeighbor: 15 }], chronicle: true },
      { id: 'refuse', effects: [{ relation: 'neighbor', add: -10 }] },
    ],
  },
  {
    id: 'overlord_demand', when: [{ vassal: true }], weight: 4, cooldown: 32, neighbor: 'overlord',
    choices: [
      { id: 'yield', requires: [{ res: 'food', gte: 15 }, { res: 'wood', gte: 10 }], effects: [{ res: 'food', add: -15 }, { res: 'wood', add: -10 }] },
      { id: 'refuse', effects: [{ relation: 'neighbor', add: -20 }, { chance: 0.4, then: [{ pillage: 1 }] }] },
    ],
  },
  {
    id: 'liberation', when: [{ vassal: true }, { outmatchOverlord: true }], weight: 5, cooldown: 64, neighbor: 'overlord',
    choices: [
      { id: 'rise', effects: [{ battle: 'neighbor', then: [{ vassal: false }], otherwise: [{ pillage: 1 }] }] },
      { id: 'wait', effects: [] },
    ],
  },
  {
    id: 'border_claim', when: [], weight: 0, forced: true, neighbor: 'random',
    choices: [
      { id: 'press', effects: [{ battle: 'neighbor', then: [{ land: 20 }, { relation: 'neighbor', add: -15 }], otherwise: [{ relation: 'neighbor', add: -20 }] }] },
      { id: 'negotiate', effects: [{ chance: 0.5, then: [{ land: 10 }, { relation: 'neighbor', add: -5 }], otherwise: [{ relation: 'neighbor', add: -10 }] }] },
      { id: 'withdraw', effects: [{ relation: 'neighbor', add: 5 }] },
    ],
  },
  { id: 'levy_return', when: [], weight: 0, forced: true, choices: [{ id: 'back', effects: [{ levyReturn: true }] }] },
];
