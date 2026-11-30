import type { EventDef } from './eventTypes';

const CITY = { rank: 'city' } as const;

/** Life in a town: its domain beyond the map. */
export const CITY_LIFE: EventDef[] = [
  // a village of the domain pushed too far rises (opened by the seasons of the domain)
  {
    id: 'village_revolt', when: [CITY], weight: 0, forced: true,
    choices: [
      { id: 'soldiers', requires: [{ villageWeaker: true }], effects: [{ village: 'crush' }, { mood: -5 }], chronicle: true },
      { id: 'concede', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { village: 'concede' }] },
      { id: 'release', effects: [{ village: 'release' }] },
    ],
  },
  // the king's war at the frontier: soldiers, écus, or a refusal
  {
    id: 'royal_war', when: [CITY, { belowRank: 'kingdom' }, { minDay: 8 }], weight: 3, cooldown: 32,
    choices: [
      { id: 'send', requires: [{ soldiers: { gte: 2 } }], effects: [{ warLevy: true }, { relation: 'lord', add: 15 }], chronicle: true },
      { id: 'pay', requires: [{ res: 'gold', gte: 60 }], effects: [{ warFee: true }, { relation: 'lord', add: 5 }] },
      { id: 'refuse', effects: [{ relation: 'lord', add: -25 }], chronicle: true },
    ],
  },
  { id: 'royal_war_return', when: [], weight: 0, forced: true, choices: [{ id: 'back', effects: [{ warReturn: true }] }] },
  // the campaign: preparation, battle, siege; and the enemy at our walls
  {
    id: 'campaign_prepare', when: [], weight: 0, forced: true,
    choices: [
      { id: 'fast', effects: [{ campaign: 'fast' }] },
      { id: 'engines', requires: [{ res: 'wood', gte: 40 }, { res: 'tools', gte: 10 }], effects: [{ campaign: 'engines' }] },
      { id: 'mercenaries', requires: [{ res: 'gold', gte: 150 }], effects: [{ campaign: 'mercenaries' }] },
    ],
  },
  {
    id: 'campaign_battle', when: [], weight: 0, forced: true,
    choices: [
      { id: 'charge', effects: [{ campaign: 'charge' }] },
      { id: 'hold', effects: [{ campaign: 'hold' }] },
      { id: 'ruse', requires: [{ captain: true }], effects: [{ campaign: 'ruse' }] },
    ],
  },
  {
    id: 'campaign_siege', when: [], weight: 0, forced: true,
    choices: [
      { id: 'assault', effects: [{ campaign: 'assault' }] },
      { id: 'starve', effects: [{ campaign: 'starve' }] },
      { id: 'negotiate', effects: [{ campaign: 'negotiate' }] },
    ],
  },
  {
    id: 'town_siege', when: [], weight: 0, forced: true,
    choices: [
      { id: 'hold', effects: [{ siegeDefense: 'hold' }] },
      { id: 'ransom', requires: [{ res: 'gold', gte: 100 }], effects: [{ siegeDefense: 'ransom' }] },
    ],
  },
  { id: 'rank_kingdom', when: [], weight: 0, forced: true, choices: [{ id: 'continue', effects: [{ mood: 10 }] }] },
  // the captain comes with the arsenal
  {
    id: 'captain_settles', when: [CITY, { built: 'arsenal' }], weight: 8, once: true,
    choices: [
      { id: 'welcome', effects: [{ settle: 'captain' }, { mood: 2 }], chronicle: true },
      { id: 'oath', effects: [{ settle: 'captain' }, { relation: 'lord', add: -5 }, { mood: 4 }], chronicle: true },
    ],
  },
];
