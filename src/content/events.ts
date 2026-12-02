import type { EventDef } from './eventTypes';
import { FESTIVALS } from './festivals';
import { DIPLOMACY_EVENTS } from './eventsDiplomacy';
import { VILLAGE_LIFE } from './eventsVillage';
import { BOURG_LIFE } from './eventsBourg';
import { CITY_LIFE } from './eventsCity';
import { ARC_EVENTS } from './eventsArcs';

/** Events the game itself opens: succession, regency, revolt, education, returns. */
const FORCED: EventDef[] = [
  { id: 'succession', when: [], weight: 0, forced: true, dynamic: 'succession', choices: [] },
  {
    id: 'succession_regency_end', when: [], weight: 0, forced: true,
    choices: [{ id: 'crown', effects: [{ crown: 'subject' }] }],
  },
  {
    id: 'revolt', when: [{ alive: 'ambitious' }], weight: 0, forced: true,
    choices: [
      { id: 'yield', effects: [{ crown: 'ambitious' }], chronicle: true },
      {
        id: 'repress', chronicle: true,
        effects: [{ chance: 0.5, then: [{ mood: -5 }, { moodOf: 'ambitious', add: -30 }], otherwise: [{ crown: 'ambitious' }, { mood: -10 }] }],
      },
      { id: 'reforms', chronicle: true, effects: [{ mood: 15 }, { moodOf: 'ambitious', add: 20 }, { flag: 'reforms', set: true }, { later: 'revolt_check', days: 32 }] },
    ],
  },
  {
    id: 'revolt_check', when: [], weight: 0, forced: true,
    choices: [{
      id: 'answer',
      effects: [{
        when: [{ built: 'chapel' }], then: [{ mood: 5 }],
        otherwise: [{ when: [{ built: 'well' }], then: [{ mood: 5 }], otherwise: [{ later: 'revolt', days: 0 }] }],
      }],
    }],
  },
  {
    id: 'education', when: [], weight: 6, cooldown: 8, subject: 'chiefChild',
    choices: [
      { id: 'letters', requires: [{ alive: 'friar' }], effects: [{ educate: 'lettered' }], chronicle: true },
      { id: 'arms', effects: [{ educate: 'seasoned' }], chronicle: true },
      { id: 'page', requires: [{ res: 'gold', gte: 15 }], effects: [{ res: 'gold', add: -15 }, { sendAway: 'subject' }, { later: 'page_return', days: 64 }], chronicle: true },
      { id: 'woods', effects: [{ educate: 'woodwise' }], chronicle: true },
    ],
  },
  {
    id: 'page_return', when: [], weight: 0, forced: true,
    choices: [{ id: 'welcome', effects: [{ comeBack: 'subject' }, { educate: 'courtly' }], chronicle: true }],
  },
  { id: 'rank_village', when: [], weight: 0, forced: true, choices: [{ id: 'continue', effects: [] }] },
  { id: 'rank_city', when: [], weight: 0, forced: true, choices: [{ id: 'continue', effects: [] }] },
  { id: 'rank_bourg', when: [], weight: 0, forced: true, choices: [{ id: 'continue', effects: [{ settle: 'merchant' }] }] },
  {
    id: 'fever_family_join', when: [], weight: 0, forced: true,
    choices: [{ id: 'welcome', effects: [{ arrive: 3 }], chronicle: true }],
  },
];

/** The four notables' threads. */
const NOTABLES: EventDef[] = [
  {
    id: 'elder_remedy', when: [{ wise: true }, { sickAny: true }], weight: 4, cooldown: 24,
    choices: [
      { id: 'gather', requires: [{ res: 'food', gte: 10 }], effects: [{ res: 'food', add: -10 }, { cure: 3 }] },
      { id: 'pray', effects: [{ mood: 2 }, { chance: 0.3, then: [{ cure: 1 }] }] },
    ],
  },
  {
    // surely offered in the second year (healer.ts): Bertille becomes Ermengarde's apprentice, or not
    id: 'elder_apprentice', forced: true, when: [{ alive: 'elder' }, { alive: 'healer' }, { flag: 'healer', is: false }], weight: 0, once: true,
    choices: [
      { id: 'teach', effects: [{ flag: 'healer', set: true }, { moodOf: 'elder', add: 10 }, { moodOf: 'healer', add: 10 }], chronicle: true },
      { id: 'refuse', effects: [{ moodOf: 'elder', add: -10 }] },
    ],
  },
  {
    // Ermengarde's last winter, once she is 72 (healer.ts): she dies; Bertille, if she learnt from her, takes her place
    id: 'elder_farewell', forced: true, when: [{ alive: 'elder' }], weight: 0, once: true,
    choices: [
      { id: 'vigil', requires: [{ res: 'wood', gte: 10 }, { res: 'food', gte: 10 }],
        effects: [{ res: 'wood', add: -10 }, { res: 'food', add: -10 }, { mood: 4 }, { passOn: true }, { when: [{ wise: true }], then: [] }] },
      { id: 'simple', effects: [{ passOn: true }, { when: [{ wise: true }], then: [] }] },
    ],
  },
  {
    id: 'ambitious_challenge', when: [{ alive: 'ambitious' }, { minDay: 10 }], weight: 3, cooldown: 48,
    choices: [
      { id: 'rebuke', effects: [{ mood: -3 }, { moodOf: 'ambitious', add: -20 }, { grudge: 1 }] },
      { id: 'listen', effects: [{ moodOf: 'ambitious', add: 10 }] },
      { id: 'works', effects: [{ buff: 'fastBuild', days: 32 }, { moodOf: 'ambitious', add: 15 }] },
      {
        id: 'duel',
        effects: [{ chance: 0.6, then: [{ moodOf: 'ambitious', add: -10 }, { mood: 5 }, { grudge: 1 }], otherwise: [{ mood: -8 }, { moodOf: 'ambitious', add: 10 }] }],
      },
    ],
  },
  {
    id: 'ambitious_wedding', when: [{ alive: 'ambitious' }, { minDay: 30 }, { flag: 'aldric_wed', is: false }], weight: 2, once: true,
    choices: [
      { id: 'bless', effects: [{ mood: 5 }, { moodOf: 'ambitious', add: 15 }, { flag: 'aldric_wed', set: true }], chronicle: true },
      { id: 'refuse', effects: [{ moodOf: 'ambitious', add: -25 }, { grudge: 1 }], chronicle: true },
    ],
  },
  {
    id: 'carpenter_offer', when: [{ alive: 'carpenter' }, { minDay: 8 }], weight: 3, cooldown: 64,
    choices: [
      { id: 'accept', requires: [{ res: 'wood', gte: 20 }], effects: [{ res: 'wood', add: -20 }, { buff: 'fastBuild', days: 64 }] },
      { id: 'decline', effects: [{ moodOf: 'carpenter', add: -5 }] },
    ],
  },
  {
    id: 'carpenter_cross', when: [{ alive: 'carpenter' }, { alive: 'friar' }, { site: 'chapel' }], weight: 5, once: true,
    choices: [
      { id: 'mediate', requires: [{ res: 'gold', gte: 5 }], effects: [{ res: 'gold', add: -5 }, { flag: 'reconciled', set: true }, { moodOf: 'carpenter', add: 5 }, { moodOf: 'friar', add: 5 }, { buff: 'fastBuild', days: 16 }], chronicle: true },
      { id: 'friar', effects: [{ moodOf: 'carpenter', add: -20 }] },
      { id: 'carpenter', effects: [{ moodOf: 'friar', add: -20 }] },
    ],
  },
  {
    id: 'carpenter_injury', when: [{ alive: 'carpenter' }, { minDay: 20 }], weight: 2, cooldown: 96,
    choices: [
      { id: 'rest', effects: [{ sickenRole: 'carpenter' }] },
      { id: 'continue', effects: [{ chance: 0.25, then: [{ kill: 'carpenter' }] }] },
    ],
  },
  {
    id: 'friar_tithe', when: [{ alive: 'friar' }, { minDay: 6 }], weight: 3, cooldown: 64,
    choices: [
      { id: 'food', requires: [{ res: 'food', gte: 15 }], effects: [{ res: 'food', add: -15 }, { mood: 3 }, { moodOf: 'friar', add: 10 }] },
      { id: 'gold', requires: [{ res: 'gold', gte: 5 }], effects: [{ res: 'gold', add: -5 }, { moodOf: 'friar', add: 8 }] },
      { id: 'nothing', effects: [{ moodOf: 'friar', add: -15 }] },
      { id: 'own', requires: [{ res: 'gold', gte: 5 }], effects: [{ res: 'gold', add: -5 }, { mood: 8 }, { moodOf: 'friar', add: 15 }] },
    ],
  },
  {
    id: 'friar_school', when: [{ alive: 'friar' }, { built: 'chapel' }], weight: 3, once: true,
    choices: [
      // the school is a building to raise now (Axel, 02/12): unlocked here, open once it stands (legacy.ts)
      { id: 'accept', effects: [{ unlock: 'school' }, { mood: 3 }], chronicle: true },
      { id: 'refuse', effects: [{ moodOf: 'friar', add: -10 }] },
    ],
  },
  {
    id: 'friar_strange_words', when: [{ alive: 'friar' }, { pop: { gte: 10 } }], weight: 2, once: true, subject: 'randomAdult',
    choices: [
      { id: 'protect', effects: [{ voice: 'church', add: -10 }, { moodOf: 'friar', add: -15 }, { mood: 3 }], chronicle: true },
      { id: 'deliver', effects: [{ voice: 'church', add: 10 }, { voice: 'commons', add: -5 }, { leave: 'subject' }, { mood: -5 }, { flag: 'harsh', set: true }], chronicle: true },
    ],
  },
];

/** Life in the hamlet, the seasons, and the two grave choices. */
const VILLAGE: EventDef[] = [
  {
    id: 'wolves', when: [{ season: [3] }], weight: 3, cooldown: 96,
    choices: [
      { id: 'hunt', effects: [{ chance: 0.2, then: [{ kill: 'random' }], otherwise: [{ mood: 4 }] }] },
      { id: 'palisade', requires: [{ flag: 'palisade', is: false }, { res: 'wood', gte: 25 }], effects: [{ res: 'wood', add: -25 }, { mark: 'palisade' }] },
      { id: 'ignore', effects: [{ res: 'food', add: -20 }] },
      { id: 'lead', requires: [{ chiefTrait: 'seasoned' }], effects: [{ mood: 6 }] },
      { id: 'shelter', requires: [{ flag: 'palisade', is: true }], effects: [{ mood: 2 }] },
    ],
  },
  {
    // never drawn at random: it comes once a year, in autumn, when the granaries hold 8 days of food (sim/festivals)
    id: 'harvest_feast', when: [], weight: 0, forced: true,
    choices: [
      { id: 'feast', effects: [{ res: 'food', add: -30 }, { mood: 12 }, { buff: 'feast', days: 8 }], chronicle: true },
      { id: 'keep', effects: [{ mood: -2 }] },
    ],
  },
  {
    id: 'lost_child', when: [], weight: 2, cooldown: 128, subject: 'randomChild',
    choices: [
      { id: 'search', effects: [{ res: 'food', add: -10 }] },
      { id: 'pray', effects: [{ chance: 0.5, then: [], otherwise: [{ kill: 'subject' }] }] },
      { id: 'track', requires: [{ chiefTrait: 'woodwise' }], effects: [] },
    ],
  },
  {
    id: 'storm_roof', when: [{ season: [0, 2] }], weight: 2, cooldown: 96,
    choices: [
      { id: 'repair', requires: [{ res: 'wood', gte: 15 }], effects: [{ res: 'wood', add: -15 }] },
      { id: 'leave', effects: [{ mood: -8 }] },
    ],
  },
  {
    // a couple of day-labourers ask to stay: the commonest offer to settle
    id: 'travellers_settle', when: [{ freeBeds: 2 }, { mood: { gte: 55 } }, { minDay: 12 }], weight: 2, cooldown: 32, welcoming: true,
    choices: [
      { id: 'welcome', requires: [{ res: 'food', gte: 10 }], effects: [{ res: 'food', add: -10 }, { arrive: 2 }], chronicle: true },
      { id: 'no', effects: [] },
    ],
  },
  {
    id: 'refugees', when: [{ season: [0] }, { minDay: 30 }], weight: 3, cooldown: 64, welcoming: true,
    choices: [
      { id: 'accept', effects: [{ arrive: 3 }, { res: 'food', add: -10 }], chronicle: true },
      { id: 'refuse', effects: [{ mood: -4 }, { moodOf: 'friar', add: -10 }] },
      { id: 'letter', requires: [{ chiefTrait: 'courtly' }], effects: [{ arrive: 3 }], chronicle: true },
    ],
  },
  {
    id: 'merchant', when: [], weight: 3, cooldown: 48,
    choices: [
      { id: 'sell', requires: [{ res: 'food', gte: 30 }], effects: [{ res: 'food', add: -30 }, { res: 'gold', add: 12 }] },
      { id: 'tools', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { res: 'tools', add: 5 }] },
      { id: 'away', effects: [] },
      { id: 'haggle', requires: [{ chiefTrait: 'lettered' }, { res: 'food', gte: 30 }], effects: [{ res: 'food', add: -30 }, { res: 'gold', add: 18 }] },
    ],
  },
  {
    id: 'quarrel', when: [{ pop: { gte: 10 } }], weight: 2, cooldown: 96,
    choices: [
      { id: 'eldest', effects: [{ voice: 'commons', add: -5 }, { mood: -2 }] },
      { id: 'lots', effects: [{ chance: 0.5, then: [{ mood: 1 }], otherwise: [{ mood: -3 }] }] },
      { id: 'build', effects: [{ voice: 'commons', add: 10 }, { flag: 'promised_hut', set: true }, { later: 'promised_hut_due', days: 24 }] },
    ],
  },
  {
    // the promised hut is still not built (finishing any home in time cancels this)
    id: 'promised_hut_due', when: [], weight: 0, forced: true,
    choices: [{ id: 'sorry', effects: [{ mood: -6 }, { flag: 'promised_hut', set: false }], chronicle: true }],
  },
  {
    id: 'chief_illness', when: [{ minDay: 40 }], weight: 1, cooldown: 160,
    choices: [
      { id: 'rest', effects: [{ buff: 'chiefRest', days: 8 }] },
      { id: 'continue', effects: [{ chance: 0.2, then: [{ kill: 'chief' }] }] },
    ],
  },
  {
    id: 'thief', when: [{ minDay: 16 }], weight: 3, once: true, moral: true,
    choices: [
      // hanged, the band at the ford gets another chief; shamed or spared, he leads it (spared, he owes you his life); kept, he lives here
      { id: 'lord', effects: [{ mark: 'gallows' }, { flag: 'harsh', set: true }, { mood: -2 }, { flag: 'garin_dead', set: true }], chronicle: true },
      { id: 'pillory', effects: [{ mark: 'pillory' }, { mood: -3 }, { flag: 'garin_band', set: true }], chronicle: true },
      { id: 'hide', requires: [{ res: 'food', gte: 10 }], effects: [{ res: 'food', add: -10 }, { moodOf: 'friar', add: 10 }, { flag: 'merciful', set: true }, { flag: 'garin_band', set: true }, { flag: 'garin_owes', set: true }], chronicle: true },
      { id: 'welcome', effects: [{ settle: 'rogue' }], chronicle: true },
      { id: 'judge', effects: [{ mood: 4 }, { flag: 'merciful', set: true }, { flag: 'garin_band', set: true }, { flag: 'garin_owes', set: true }], chronicle: true },
    ],
  },
  {
    id: 'fever_family', when: [{ season: [3] }], weight: 4, once: true, moral: true,
    choices: [
      { id: 'welcome', effects: [{ arrive: 3 }, { sicken: 3 }], chronicle: true },
      { id: 'apart', requires: [{ res: 'wood', gte: 20 }, { res: 'food', gte: 15 }], effects: [{ res: 'wood', add: -20 }, { res: 'food', add: -15 }, { later: 'fever_family_join', days: 8 }], chronicle: true },
      { id: 'close', effects: [{ mood: -10 }, { flag: 'closed_door', set: true }, { moodOf: 'friar', add: -30 }], chronicle: true },
    ],
  },
  {
    id: 'winter_council', when: [{ season: [2] }, { wise: true }], weight: 6, cooldown: 64,
    choices: [{ id: 'ready', effects: [] }],
  },
];

/** The hamlet's events. */
export const EVENTS: EventDef[] = [...FORCED, ...NOTABLES, ...VILLAGE, ...DIPLOMACY_EVENTS, ...VILLAGE_LIFE, ...BOURG_LIFE, ...CITY_LIFE, ...ARC_EVENTS, ...FESTIVALS];
