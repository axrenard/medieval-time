import type { Effect, EventDef } from './eventTypes';

const V = { rank: 'village' } as const;
const miller = (flag: string): Effect[] => ['miller_trusted', 'miller_weighed', 'miller_fined'].map((f) => ({ flag: f, set: f === flag }));

/** Life in a village (rank of village only): its new trades, its two new notables, its goods. */
export const VILLAGE_LIFE: EventDef[] = [
  // ---- the two notables of the village arrive with their workplace
  {
    id: 'miller_settles', when: [V, { built: 'mill' }], weight: 6, once: true,
    choices: [
      { id: 'welcome', effects: [{ settle: 'miller' }, { mood: 2 }], chronicle: true },
      { id: 'fee', effects: [{ settle: 'miller' }, { res: 'gold', add: 10 }, { moodOf: 'miller', add: -15 }], chronicle: true },
    ],
  },
  {
    id: 'smith_settles', when: [V, { built: 'forge' }], weight: 6, once: true,
    choices: [
      { id: 'welcome', effects: [{ settle: 'smith' }, { mood: 2 }], chronicle: true },
      { id: 'tools', effects: [{ settle: 'smith' }, { res: 'tools', add: 4 }, { moodOf: 'smith', add: -10 }], chronicle: true },
    ],
  },
  // ---- their threads
  {
    id: 'miller_flour', when: [V, { alive: 'miller' }, { minDay: 40 }], weight: 3, cooldown: 128,
    choices: [
      // the last word on him decides how he behaves in the famine (famine_* in eventsArcs.ts)
      { id: 'trust', effects: [{ moodOf: 'miller', add: 10 }, { mood: -3 }, ...miller('miller_trusted')] },
      { id: 'weigh', effects: [...miller('miller_weighed'), { chance: 0.5, then: [{ res: 'food', add: 25 }, { moodOf: 'miller', add: -15 }, { mood: 3 }], otherwise: [{ moodOf: 'miller', add: -20 }] }] },
      { id: 'fine', effects: [{ res: 'gold', add: 8 }, { moodOf: 'miller', add: -25 }, ...miller('miller_fined')] },
    ],
  },
  {
    id: 'smith_arms', when: [V, { alive: 'smith' }, { flag: 'arms', is: false }], weight: 3, cooldown: 96,
    choices: [
      { id: 'arms', requires: [{ res: 'iron', gte: 6 }], effects: [{ res: 'iron', add: -6 }, { flag: 'arms', set: true }, { moodOf: 'smith', add: 10 }], chronicle: true },
      { id: 'ploughs', requires: [{ res: 'iron', gte: 6 }], effects: [{ res: 'iron', add: -6 }, { buff: 'blessedFields', days: 32 }] },
      { id: 'later', effects: [{ moodOf: 'smith', add: -5 }] },
    ],
  },
  {
    id: 'smith_apprentice', when: [V, { alive: 'smith' }, { alive: 'ambitious' }], weight: 2, once: true,
    choices: [
      { id: 'yes', effects: [{ moodOf: 'ambitious', add: 15 }, { moodOf: 'smith', add: 5 }, { res: 'tools', add: 3 }] },
      { id: 'no', effects: [{ moodOf: 'ambitious', add: -10 }] },
    ],
  },
  // ---- the goods
  {
    id: 'cloth_merchant', when: [V, { res: 'cloth', gte: 10 }], weight: 3, cooldown: 64,
    choices: [
      { id: 'sell', effects: [{ res: 'cloth', add: -10 }, { res: 'gold', add: 55 }] },
      { id: 'keep', effects: [] },
    ],
  },
  {
    id: 'tavern_brawl', when: [V, { built: 'brewery' }, { res: 'beer', gte: 5 }], weight: 2, cooldown: 96,
    choices: [
      { id: 'punish', effects: [{ mood: -2 }, { res: 'gold', add: 5 }] },
      { id: 'round', effects: [{ res: 'beer', add: -5 }, { mood: 4 }] },
    ],
  },
  {
    id: 'sheep_sickness', when: [V, { built: 'pasture' }, { minDay: 60 }], weight: 2, cooldown: 128,
    choices: [
      { id: 'cull', effects: [{ res: 'wool', add: -15 }, { mood: -2 }] },
      { id: 'pray', effects: [{ chance: 0.5, then: [{ mood: 2 }], otherwise: [{ res: 'wool', add: -30 }, { mood: -4 }] }] },
    ],
  },
  {
    id: 'rich_vein', when: [V, { built: 'mine' }], weight: 2, cooldown: 160,
    choices: [
      { id: 'dig', effects: [{ res: 'iron', add: 15 }] },
      { id: 'sell', effects: [{ res: 'gold', add: 25 }, { relation: 'lord', add: 5 }] },
    ],
  },
  {
    id: 'winter_cloaks', when: [V, { season: [3] }, { res: 'cloth', gte: 8 }], weight: 3, cooldown: 128,
    choices: [
      { id: 'give', effects: [{ res: 'cloth', add: -8 }, { mood: 6 }, { cure: 1 }] },
      { id: 'keep', effects: [] },
    ],
  },
  {
    // only once the iron is there (a mine at work); put off, it may come back two seasons later
    id: 'chapel_bell', when: [V, { built: 'chapel' }, { flag: 'bell', is: false }, { res: 'iron', gte: 8 }], weight: 2, cooldown: 16,
    choices: [
      { id: 'cast', requires: [{ res: 'iron', gte: 8 }, { res: 'gold', gte: 20 }], effects: [{ res: 'iron', add: -8 }, { res: 'gold', add: -20 }, { mood: 8 }, { flag: 'bell', set: true }], chronicle: true },
      { id: 'later', effects: [] },
    ],
  },
  // ---- the notables of the hamlet in the village
  {
    id: 'aldric_clearing', when: [V, { alive: 'ambitious' }, { minDay: 50 }], weight: 2, once: true,
    choices: [
      { id: 'allow', effects: [{ land: 20 }, { moodOf: 'ambitious', add: 15 }, { relation: 'lord', add: -5 }, { flag: 'aldric_cleared', set: true }] },
      { id: 'forbid', effects: [{ moodOf: 'ambitious', add: -15 }] },
    ],
  },
  {
    id: 'elder_loom', when: [V, { wise: true }, { built: 'weaver' }], weight: 2, once: true,
    choices: [
      { id: 'yes', requires: [{ res: 'wool', gte: 10 }], effects: [{ res: 'wool', add: -10 }, { res: 'cloth', add: 6 }, { moodOf: 'elder', add: 10 }] },
      { id: 'no', effects: [{ moodOf: 'elder', add: -5 }] },
    ],
  },
  {
    id: 'friar_beer', when: [V, { alive: 'friar' }, { built: 'brewery' }], weight: 2, once: true,
    choices: [
      { id: 'sunday', effects: [{ mood: -3 }, { moodOf: 'friar', add: 15 }] },
      { id: 'ignore', effects: [{ mood: 2 }, { moodOf: 'friar', add: -15 }] },
    ],
  },
  // ---- the priest (comes with the lord's letter)
  {
    id: 'priest_tithe', when: [V, { alive: 'priest' }], weight: 3, cooldown: 96,
    choices: [
      { id: 'pay', requires: [{ res: 'food', gte: 20 }], effects: [{ res: 'food', add: -20 }, { moodOf: 'priest', add: 10 }, { mood: 3 }] },
      { id: 'half', requires: [{ res: 'food', gte: 10 }], effects: [{ res: 'food', add: -10 }] },
      { id: 'refuse', effects: [{ moodOf: 'priest', add: -15 }, { mood: -2 }] },
    ],
  },
  {
    id: 'priest_friar', when: [V, { alive: 'priest' }, { alive: 'friar' }], weight: 3, once: true,
    choices: [
      { id: 'priest', effects: [{ moodOf: 'priest', add: 15 }, { moodOf: 'friar', add: -20 }] },
      { id: 'friar', effects: [{ moodOf: 'friar', add: 15 }, { moodOf: 'priest', add: -20 }] },
      { id: 'share', requires: [{ res: 'gold', gte: 5 }], effects: [{ res: 'gold', add: -5 }, { moodOf: 'priest', add: 5 }, { moodOf: 'friar', add: 5 }] },
    ],
  },
  {
    id: 'priest_baptisms', when: [V, { alive: 'priest' }, { pop: { gte: 24 } }], weight: 2, cooldown: 128,
    choices: [
      { id: 'feast', requires: [{ res: 'food', gte: 15 }], effects: [{ res: 'food', add: -15 }, { mood: 5 }, { moodOf: 'priest', add: 5 }] },
      { id: 'simple', effects: [{ mood: 1 }] },
    ],
  },
  {
    id: 'priest_confession', when: [V, { alive: 'priest' }, { alive: 'ambitious' }, { minDay: 60 }], weight: 2, once: true,
    choices: [
      { id: 'summon', effects: [{ moodOf: 'ambitious', add: -15 }, { mood: 2 }] },
      { id: 'trust', effects: [{ moodOf: 'ambitious', add: 10 }, { moodOf: 'priest', add: -10 }] },
    ],
  },
  {
    id: 'priest_relic', when: [V, { alive: 'priest' }, { flag: 'relic', is: false }], weight: 2, once: true,
    choices: [
      { id: 'buy', requires: [{ res: 'gold', gte: 25 }], effects: [{ voice: 'church', add: 10 }, { res: 'gold', add: -25 }, { mood: 8 }, { moodOf: 'priest', add: 10 }, { flag: 'relic', set: true }], chronicle: true },
      { id: 'refuse', effects: [{ voice: 'church', add: -5 }, { moodOf: 'priest', add: -5 }] },
    ],
  },
  {
    // the relic draws pilgrims to the chapel
    id: 'relic_pilgrims', when: [V, { flag: 'relic', is: true }, { built: 'chapel' }], weight: 2, cooldown: 96,
    choices: [
      { id: 'welcome', requires: [{ res: 'food', gte: 10 }], effects: [{ res: 'food', add: -10 }, { res: 'gold', add: 15 }, { mood: 2 }] },
      { id: 'no', effects: [] },
    ],
  },
  // ---- the village grows
  {
    id: 'families_come', when: [V, { freeBeds: 4 }, { mood: { gte: 55 } }], weight: 2, cooldown: 64, welcoming: true,
    choices: [
      { id: 'welcome', requires: [{ res: 'food', gte: 20 }], effects: [{ res: 'food', add: -20 }, { arrive: 3 }], chronicle: true },
      { id: 'no', effects: [] },
    ],
  },
  {
    id: 'market_day', when: [V, { season: [1, 2] }], weight: 2, cooldown: 64,
    choices: [
      { id: 'hold', requires: [{ res: 'food', gte: 20 }], effects: [{ res: 'food', add: -20 }, { res: 'gold', add: 18 }, { mood: 2 }] },
      { id: 'skip', effects: [] },
    ],
  },
  // ---- écus that bring people (sim/settlers.ts): the crier's family, the serfs bought free, the free fair of autumn
  {
    id: 'crier_family', when: [V], weight: 0, forced: true,
    choices: [{
      id: 'welcome', chronicle: true,
      // three of them, four if the village is liked, five if it is loved (and there are beds)
      effects: [{ when: [{ mood: { gte: 80 } }, { freeBeds: 5 }], then: [{ arrive: 5 }],
        otherwise: [{ when: [{ mood: { gte: 60 } }, { freeBeds: 4 }], then: [{ arrive: 4 }], otherwise: [{ arrive: 3 }] }] }],
    }],
  },
  { id: 'serfs_freed', when: [V], weight: 0, forced: true, choices: [{ id: 'welcome', effects: [{ arrive: 3 }, { mood: 1 }], chronicle: true }] },
  {
    id: 'free_fair', when: [V], weight: 0, forced: true,
    choices: [
      { id: 'stalls', requires: [{ res: 'food', gte: 20 }], effects: [{ res: 'food', add: -20 }, { res: 'gold', add: 90 }, { mood: 4 }, { when: [{ freeBeds: 2 }], then: [{ chance: 0.6, then: [{ arrive: 2 }] }] }] },
      { id: 'stroll', effects: [{ res: 'gold', add: 40 }, { mood: 2 }, { when: [{ freeBeds: 1 }], then: [{ chance: 0.3, then: [{ arrive: 1 }] }] }] },
    ],
  },
];
