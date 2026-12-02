import type { EventDef } from './eventTypes';

const B = { rank: 'bourg' } as const;

/** Life in a bourg (rank of bourg only): its market, its fair, its burghers. */
export const BOURG_LIFE: EventDef[] = [
  // ---- the charter of franchise (triggered 16 days after the bourg is born), and the riot if it is refused
  {
    id: 'charter', when: [], weight: 0, forced: true,
    choices: [
      { id: 'grant', effects: [{ voice: 'guilds', add: 20 }, { flag: 'council', set: true }, { relation: 'lord', add: -25 }, { mood: 8 }], chronicle: true },
      { id: 'buy', requires: [{ res: 'gold', gte: 200 }], effects: [{ voice: 'guilds', add: 15 }, { res: 'gold', add: -200 }, { flag: 'council', set: true }, { relation: 'lord', add: 5 }, { mood: 5 }], chronicle: true },
      { id: 'refuse', effects: [{ voice: 'guilds', add: -20 }, { mood: -12 }, { relation: 'lord', add: 10 }, { later: 'burghers_riot', days: 8 }], chronicle: true },
    ],
  },
  {
    id: 'burghers_riot', when: [], weight: 0, forced: true,
    choices: [
      // no repression without a charter (Axel, 30/11): the riot always ends with the council
      { id: 'yield', effects: [{ voice: 'guilds', add: 10 }, { flag: 'council', set: true }, { mood: 6 }, { relation: 'lord', add: -15 }], chronicle: true },
    ],
  },
  // ---- the yearly fair, on the first day of summer (triggered by the market)
  {
    id: 'fair', when: [], weight: 0, forced: true,
    choices: [
      { id: 'spices', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { mood: 6 }, { buff: 'feast', days: 4 }] },
      { id: 'cloth', requires: [{ res: 'cloth', gte: 20 }], effects: [{ res: 'cloth', add: -20 }, { res: 'gold', add: 130 }] },
      { id: 'glass', requires: [{ built: 'church' }, { flag: 'glass', is: false }, { res: 'gold', gte: 50 }], effects: [{ res: 'gold', add: -50 }, { mood: 8 }, { flag: 'glass', set: true }], chronicle: true },
      { id: 'stroll', effects: [{ mood: 2 }] },
    ],
  },
  // ---- defending the bourg
  {
    id: 'militia_call', when: [B, { flag: 'militia', is: false }, { minDay: 8 }], weight: 4, cooldown: 64,
    choices: [
      { id: 'arm', requires: [{ res: 'iron', gte: 10 }, { res: 'tools', gte: 5 }], effects: [{ voice: 'guilds', add: 10 }, { voice: 'commons', add: 5 }, { res: 'iron', add: -10 }, { res: 'tools', add: -5 }, { flag: 'militia', set: true }, { mood: 2 }], chronicle: true },
      { id: 'later', effects: [] },
    ],
  },
  {
    id: 'night_watch', when: [B, { flag: 'watch', is: false }], weight: 3, once: true,
    choices: [
      // Aldric becomes the sergeant of the watch; not paying it after promising it to him counts double in his grudge
      {
        id: 'set', requires: [{ res: 'gold', gte: 20 }], chronicle: true,
        effects: [{ res: 'gold', add: -20 }, { flag: 'watch', set: true }, { when: [{ alive: 'ambitious' }], then: [{ flag: 'aldric_sergeant', set: true }, { flag: 'aldric_promise', set: false }, { moodOf: 'ambitious', add: 10 }] }],
      },
      { id: 'no', effects: [{ when: [{ alive: 'ambitious' }, { flag: 'aldric_promise', is: true }], then: [{ grudge: 2 }, { flag: 'aldric_promise', set: false }, { moodOf: 'ambitious', add: -20 }] }] },
    ],
  },
  {
    // the band's chief is Garin when he was shamed or spared in the hamlet; spared, he can be talked into guarding the ford
    id: 'brigands', when: [B, { flag: 'garin_guard', is: false }], weight: 3, cooldown: 64,
    choices: [
      { id: 'talk', requires: [{ flag: 'garin_owes', is: true }], effects: [{ flag: 'garin_guard', set: true }, { flag: 'garin_ally', set: true }, { res: 'gold', add: -10 }, { mood: 2 }], chronicle: true },
      { id: 'escort', requires: [{ res: 'gold', gte: 20 }], effects: [{ res: 'gold', add: -20 }] },
      { id: 'hunt', effects: [{ battle: 'brigands', then: [{ res: 'gold', add: 30 }, { mood: 3 }], otherwise: [{ kill: 'random' }, { mood: -3 }] }] },
      { id: 'ignore', effects: [{ market: 0.85 }, { mood: -2 }] },
    ],
  },
  {
    // the night watch keeps the fires small
    id: 'town_fire', when: [B, { flag: 'watch', is: false }, { pop: { gte: 30 } }], weight: 2, cooldown: 96,
    choices: [
      { id: 'buckets', effects: [{ fire: 1 }, { mood: -2 }] },
      { id: 'pray', effects: [{ chance: 0.5, then: [{ mood: 1 }], otherwise: [{ fire: 2 }, { mood: -4 }] }] },
    ],
  },
  {
    id: 'rival_market', when: [B, { minDay: 20 }], weight: 2, once: true,
    choices: [
      { id: 'complain', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { relation: 'lord', add: 5 }] },
      { id: 'compete', effects: [{ market: 0.8 }, { mood: 2 }] },
    ],
  },
  // ---- the lord, jealous of the bourg
  {
    id: 'jealous_lord', when: [B, { minDay: 16 }], weight: 2, cooldown: 128,
    choices: [
      { id: 'pay', requires: [{ res: 'gold', gte: 50 }], effects: [{ res: 'gold', add: -50 }, { relation: 'lord', add: 10 }] },
      { id: 'refuse', effects: [{ relation: 'lord', add: -20 }, { mood: 2 }] },
    ],
  },
  {
    id: 'bourg_levy', when: [B, { minDay: 24 }, { belowRank: 'city' }], weight: 2, cooldown: 128,
    choices: [
      { id: 'men', effects: [{ levy: 4 }, { relation: 'lord', add: 10 }, { mood: -3 }] },
      { id: 'gold', requires: [{ res: 'gold', gte: 60 }], effects: [{ res: 'gold', add: -60 }, { relation: 'lord', add: 5 }] },
      { id: 'militia', requires: [{ flag: 'militia', is: true }], effects: [{ levy: 2 }, { relation: 'lord', add: 15 }] },
    ],
  },
  // ---- the guilds and the trades
  {
    id: 'guild_privilege', when: [B, { built: 'guild' }], weight: 3, once: true,
    choices: [
      { id: 'grant', effects: [{ voice: 'guilds', add: 15 }, { voice: 'commons', add: -10 }, { res: 'gold', add: 40 }, { mood: -3 }, { flag: 'guild_monopoly', set: true }], chronicle: true },
      { id: 'refuse', effects: [{ voice: 'guilds', add: -15 }, { voice: 'commons', add: 5 }, { mood: 2 }] },
    ],
  },
  {
    id: 'guild_quarrel', when: [B, { built: 'guild' }, { minDay: 30 }], weight: 2, cooldown: 96,
    choices: [
      { id: 'weavers', effects: [{ voice: 'guilds', add: 5 }, { voice: 'commons', add: -5 }, { mood: -2 }, { res: 'cloth', add: 5 }] },
      { id: 'arbitrate', requires: [{ res: 'gold', gte: 10 }], effects: [{ voice: 'guilds', add: 5 }, { res: 'gold', add: -10 }, { mood: 2 }] },
    ],
  },
  {
    id: 'baker_weight', when: [B, { built: 'bakery' }], weight: 2, cooldown: 96,
    choices: [
      { id: 'fine', effects: [{ res: 'gold', add: 10 }, { mood: 2 }] },
      { id: 'pillory', effects: [{ mark: 'pillory' }, { mood: 3 }] },
      { id: 'ignore', effects: [{ mood: -3 }] },
    ],
  },
  {
    id: 'mason_accident', when: [B, { built: 'stonecutter' }], weight: 2, once: true,
    choices: [
      { id: 'pay', requires: [{ res: 'gold', gte: 15 }], effects: [{ res: 'gold', add: -15 }, { mood: 2 }] },
      { id: 'nothing', effects: [{ mood: -3 }] },
    ],
  },
  {
    id: 'church_consecration', when: [B, { built: 'church' }], weight: 6, once: true,
    choices: [
      { id: 'feast', requires: [{ res: 'food', gte: 30 }, { res: 'gold', gte: 20 }], effects: [{ res: 'food', add: -30 }, { res: 'gold', add: -20 }, { mood: 10 }, { relation: 'lord', add: 5 }], chronicle: true },
      { id: 'simple', effects: [{ mood: 3 }], chronicle: true },
    ],
  },
  {
    id: 'pilgrims', when: [B, { built: 'church' }], weight: 2, cooldown: 128,
    choices: [
      { id: 'welcome', requires: [{ res: 'food', gte: 20 }], effects: [{ res: 'food', add: -20 }, { res: 'gold', add: 30 }, { mood: 2 }] },
      { id: 'no', effects: [] },
    ],
  },
  // ---- Lambert the merchant
  {
    id: 'merchant_loan', when: [B, { alive: 'merchant' }, { minDay: 8 }], weight: 2, cooldown: 128,
    choices: [
      { id: 'borrow', effects: [{ res: 'gold', add: 60 }, { later: 'merchant_repay', days: 16 }] },
      { id: 'no', effects: [] },
    ],
  },
  {
    id: 'merchant_repay', when: [], weight: 0, forced: true,
    choices: [
      // Lambert lends without interest to the chief who took him in on a night of snow (snow_peddler)
      { id: 'repay', requires: [{ flag: 'lambert_debt', is: false }, { res: 'gold', gte: 80 }], effects: [{ res: 'gold', add: -80 }, { moodOf: 'merchant', add: 10 }] },
      { id: 'friend', requires: [{ flag: 'lambert_debt', is: true }, { res: 'gold', gte: 60 }], effects: [{ res: 'gold', add: -60 }, { moodOf: 'merchant', add: 15 }] },
      { id: 'default', effects: [{ moodOf: 'merchant', add: -30 }, { relation: 'lord', add: -5 }, { mood: -3 }] },
    ],
  },
  {
    id: 'merchant_caravan', when: [B, { alive: 'merchant' }], weight: 2, cooldown: 96,
    choices: [
      { id: 'invest', requires: [{ res: 'gold', gte: 40 }], effects: [{ res: 'gold', add: -40 }, { chance: 0.6, then: [{ res: 'gold', add: 100 }, { moodOf: 'merchant', add: 10 }], otherwise: [{ moodOf: 'merchant', add: -5 }] }] },
      { id: 'decline', effects: [] },
    ],
  },
  // ---- the life of the streets
  {
    id: 'traders_plague', when: [B, { pop: { gte: 30 } }, { minDay: 40 }], weight: 2, cooldown: 160,
    choices: [
      { id: 'close', effects: [{ market: 0.9 }, { mood: -3 }] },
      { id: 'open', effects: [{ sicken: 3 }] },
    ],
  },
  {
    // the hospice takes them in (Anselme's arc)
    id: 'beggars', when: [B, { built: 'hospice', is: false }], weight: 2, cooldown: 96,
    choices: [
      { id: 'alms', requires: [{ res: 'bread', gte: 10 }], effects: [{ voice: 'church', add: 5 }, { voice: 'commons', add: 5 }, { res: 'bread', add: -10 }, { mood: 3 }] },
      { id: 'chase', effects: [{ voice: 'church', add: -5 }, { voice: 'commons', add: -5 }, { mood: -2 }] },
    ],
  },
  {
    id: 'mystery_play', when: [B, { season: [1, 2] }], weight: 2, cooldown: 96,
    choices: [
      { id: 'play', requires: [{ res: 'gold', gte: 15 }], effects: [{ res: 'gold', add: -15 }, { mood: 5 }] },
      { id: 'no', effects: [] },
    ],
  },
];
