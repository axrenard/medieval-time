import type { EventDef } from './eventTypes';

/** Events the game itself opens: succession, regency, revolt, education. */
const FORCED: EventDef[] = [
  { id: 'succession', when: [], weight: 0, forced: true, dynamic: 'succession', choices: [] },
  {
    id: 'succession_regency_end', when: [], weight: 0, forced: true,
    choices: [{ id: 'crown', effects: [{ crown: 'subject' }] }],
  },
  {
    id: 'revolt', when: [], weight: 0, forced: true,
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
];

/** The hamlet's events. */
export const EVENTS: EventDef[] = [...FORCED];
