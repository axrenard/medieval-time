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
  // a relic's lie kept in the bourg comes out at the coronation: Bérenger will not crown a liar (fake_relic)
  { id: 'rank_kingdom', when: [], weight: 0, forced: true, choices: [{ id: 'continue', effects: [{ when: [{ flag: 'relic_lie', is: false }], then: [{ mood: 10 }], otherwise: [{ mood: 3 }] }] }] },
  // ---- life in the villages of the domain
  {
    id: 'village_harvest', when: [CITY], weight: 3, village: true,
    choices: [
      { id: 'help', requires: [{ res: 'food', gte: 40 }], effects: [{ res: 'food', add: -40 }, { villageMood: 12 }] },
      { id: 'ignore', effects: [{ villageMood: -15 }] },
    ],
  },
  {
    id: 'village_wolves', when: [CITY, { season: [3, 0] }], weight: 3, village: true,
    choices: [
      { id: 'hunt', requires: [{ res: 'gold', gte: 20 }], effects: [{ res: 'gold', add: -20 }, { villageMood: 6 }] },
      { id: 'ignore', effects: [{ villagePop: -1 }, { villageMood: -6 }] },
    ],
  },
  {
    id: 'village_wedding', when: [CITY], weight: 2, village: true,
    choices: [
      { id: 'bless', requires: [{ res: 'gold', gte: 15 }], effects: [{ res: 'gold', add: -15 }, { villageMood: 10 }, { mood: 2 }], chronicle: true },
      { id: 'ignore', effects: [] },
    ],
  },
  {
    id: 'village_bridge', when: [CITY], weight: 2, village: true,
    choices: [
      { id: 'pay', requires: [{ res: 'gold', gte: 60 }], effects: [{ res: 'gold', add: -60 }, { villageMood: 15 }] },
      { id: 'refuse', effects: [{ villageMood: -10 }] },
    ],
  },
  // ---- trade
  {
    id: 'spice_merchant', when: [CITY], weight: 3,
    choices: [
      { id: 'buy', requires: [{ res: 'gold', gte: 120 }], effects: [{ res: 'gold', add: -120 }, { res: 'spice', add: 20 }] },
      { id: 'refuse', effects: [] },
    ],
  },
  {
    id: 'road_toll', when: [CITY, { belowRank: 'kingdom' }], weight: 2,
    choices: [
      { id: 'pay', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }] },
      { id: 'complain', effects: [{ relation: 'lord', add: -5 }, { chance: 0.5, then: [], otherwise: [{ res: 'gold', add: -10 }] }] },
    ],
  },
  {
    id: 'lost_merchants', when: [CITY], weight: 2,
    choices: [
      { id: 'guide', effects: [{ res: 'gold', add: 40 }, { mood: 1 }] },
      { id: 'rob', effects: [{ res: 'gold', add: 90 }, { mood: -4 }, { relation: 'lord', add: -10 }], chronicle: true },
    ],
  },
  // ---- the notables
  {
    id: 'notables_ball', when: [CITY, { built: 'manor' }], weight: 3,
    choices: [
      { id: 'host', requires: [{ res: 'gold', gte: 50 }, { res: 'beer', gte: 10 }], effects: [{ res: 'gold', add: -50 }, { res: 'beer', add: -10 }, { mood: 5 }], chronicle: true },
      { id: 'decline', effects: [{ mood: -1 }] },
    ],
  },
  {
    id: 'precedence', when: [CITY, { alive: 'merchant' }, { alive: 'priest' }], weight: 2,
    choices: [
      { id: 'merchant', effects: [{ moodOf: 'merchant', add: 10 }, { moodOf: 'priest', add: -10 }] },
      { id: 'priest', effects: [{ moodOf: 'priest', add: 10 }, { moodOf: 'merchant', add: -10 }] },
      { id: 'laugh', effects: [{ mood: 1 }, { moodOf: 'merchant', add: -4 }, { moodOf: 'priest', add: -4 }] },
    ],
  },
  // ---- the army
  {
    id: 'deserter', when: [CITY, { soldiers: { gte: 2 } }], weight: 2,
    choices: [
      { id: 'hang', effects: [{ mood: -3 }, { mark: 'gallows' }] },
      { id: 'pardon', effects: [{ mood: 2 }] },
    ],
  },
  {
    id: 'knight_errant', when: [CITY], weight: 2,
    choices: [
      { id: 'hire', requires: [{ res: 'gold', gte: 80 }, { freeBeds: 1 }], effects: [{ res: 'gold', add: -80 }, { arrive: 1 }], chronicle: true },
      { id: 'feast', requires: [{ res: 'food', gte: 20 }], effects: [{ res: 'food', add: -20 }, { mood: 3 }] },
    ],
  },
  {
    id: 'tournament', when: [CITY, { built: 'barracks' }], weight: 2, cooldown: 96,
    choices: [
      { id: 'hold', requires: [{ res: 'gold', gte: 100 }], effects: [{ res: 'gold', add: -100 }, { mood: 8 }, { relation: 'lord', add: 5 }], chronicle: true },
      { id: 'refuse', effects: [] },
    ],
  },
  // ---- the king
  {
    id: 'king_marriage', when: [CITY, { belowRank: 'kingdom' }], weight: 1, once: true,
    choices: [
      { id: 'accept', effects: [{ relation: 'lord', add: 20 }, { res: 'gold', add: 100 }], chronicle: true },
      { id: 'refuse', effects: [{ relation: 'lord', add: -10 }] },
    ],
  },
  {
    id: 'king_spy', when: [CITY, { belowRank: 'kingdom' }], weight: 2,
    choices: [
      { id: 'hang', effects: [{ relation: 'lord', add: -15 }, { mood: 1 }] },
      { id: 'send', effects: [{ relation: 'lord', add: 5 }] },
    ],
  },
  // ---- the prison
  {
    id: 'cutpurse', when: [CITY, { built: 'prison' }], weight: 3,
    choices: [
      { id: 'prison', effects: [{ mood: 2 }] },
      { id: 'pillory', effects: [{ mood: 1 }, { mark: 'pillory' }] },
    ],
  },
  {
    id: 'brawl', when: [CITY, { built: 'prison' }], weight: 2,
    choices: [
      { id: 'lock', effects: [{ mood: -1 }] },
      { id: 'fine', effects: [{ res: 'gold', add: 20 }, { mood: -2 }] },
    ],
  },
  // the captain comes with the arsenal
  {
    id: 'captain_settles', when: [CITY, { built: 'arsenal' }], weight: 0, forced: true,
    choices: [
      { id: 'welcome', effects: [{ settle: 'captain' }, { mood: 2 }], chronicle: true },
      { id: 'oath', effects: [{ settle: 'captain' }, { relation: 'lord', add: -5 }, { mood: 4 }], chronicle: true },
    ],
  },
];
