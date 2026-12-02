import type { Effect, EventDef } from './eventTypes';

// The faces' arcs (Axel, 02/12): each character has a story with a plot and a moral, and the choices weigh later on.
// Parcours sheet of the Google Sheet "Événements Médiéval Time". Hooks into older events: see events*.ts (flags).
const V = { rank: 'village' } as const;
const B = { rank: 'bourg' } as const;
const CITY = { rank: 'city' } as const;
const dead = (n: number): Effect[] => Array.from({ length: n }, () => ({ kill: 'random' }) as Effect);
/** the plague's dead: one fewer with Anselme's hospice */
const plague = (n: number): Effect[] => [{ plague: n }];
/** the miller's famine happens once, whichever way the first doubt went */
const famine = { flag: 'famine', set: true } as const;

export const ARC_EVENTS: EventDef[] = [
  // ---- Ermengarde and Bertille: what is passed on outlives us
  {
    id: 'first_fever', when: [{ alive: 'elder' }, { alive: 'healer' }, { flag: 'healer', is: true }, { sickAny: true }, { minDay: 64 }], weight: 5, once: true,
    choices: [
      {
        id: 'let', chronicle: true,
        effects: [{ chance: 0.7, then: [{ cure: 99 }, { flag: 'bertille_sure', set: true }, { moodOf: 'healer', add: 10 }], otherwise: [...dead(1), { flag: 'bertille_doubt', set: true }, { moodOf: 'healer', add: -15 }] }],
      },
      { id: 'wait', effects: [{ chance: 0.5, then: [], otherwise: dead(1) }] },
      { id: 'pray', requires: [{ alive: 'friar' }], effects: [{ moodOf: 'friar', add: 10 }, { moodOf: 'healer', add: -5 }] },
    ],
  },
  {
    id: 'witch_trial', when: [B, { alive: 'elder', is: false }, { alive: 'healer' }, { flag: 'healer', is: true }, { alive: 'priest' }], weight: 3, once: true,
    choices: [
      { id: 'defend', effects: [{ voice: 'church', add: -15 }, { voice: 'commons', add: 10 }, { moodOf: 'priest', add: -20 }, { mood: -3 }, { flag: 'bertille_known', set: true }, { moodOf: 'healer', add: 15 }], chronicle: true },
      { id: 'church', effects: [{ voice: 'church', add: 15 }, { voice: 'commons', add: -10 }, { leave: 'healer' }, { moodOf: 'priest', add: 15 }], chronicle: true },
      { id: 'hide', requires: [{ alive: 'friar' }], effects: [{ voice: 'church', add: -5 }, { flag: 'healer_hidden', set: true }, { later: 'healer_back', days: 8 }, { moodOf: 'friar', add: 5 }], chronicle: true },
    ],
  },
  {
    id: 'healer_back', when: [{ alive: 'healer' }], weight: 0, forced: true,
    choices: [{ id: 'welcome', effects: [{ flag: 'healer_hidden', set: false }, { moodOf: 'healer', add: 5 }] }],
  },
  {
    // the merchants bring the plague: Bertille's quarantine, Lambert's open gates, Bérenger's processions
    id: 'great_plague', when: [CITY], weight: 2, once: true,
    choices: [
      {
        id: 'quarantine', requires: [{ wise: true }], chronicle: true,
        effects: [{ market: 0.8 }, {
          when: [{ flag: 'bertille_sure', is: true }, { flag: 'bertille_known', is: true }], then: [],
          otherwise: [{ when: [{ flag: 'bertille_doubt', is: false }], then: plague(1), otherwise: plague(3) }],
        }],
      },
      { id: 'open', requires: [{ alive: 'merchant' }], effects: [...plague(4), { mood: -8 }, { moodOf: 'merchant', add: 10 }, { res: 'gold', add: 40 }], chronicle: true },
      { id: 'processions', requires: [{ alive: 'priest' }], effects: [{ moodOf: 'priest', add: 10 }, { mood: -4 }, { chance: 0.5, then: plague(3), otherwise: plague(5) }], chronicle: true },
      { id: 'wait', effects: [...plague(4), { mood: -10 }], chronicle: true },
    ],
  },
  // ---- Aldric: an ambition stifled turns against you, one guided carries you (his grudge: events.ts, eventsVillage, eventsBourg)
  {
    id: 'aldric_share', when: [V, { alive: 'ambitious' }, { flag: 'aldric_cleared', is: true }], weight: 3, once: true,
    choices: [
      { id: 'give', effects: [{ land: -10 }, { moodOf: 'ambitious', add: 20 }, { mood: 2 }, { flag: 'aldric_loyal', set: true }], chronicle: true },
      { id: 'refuse', effects: [{ grudge: 1 }, { moodOf: 'ambitious', add: -20 }] },
      { id: 'promise', effects: [{ flag: 'aldric_promise', set: true }, { moodOf: 'ambitious', add: 10 }], chronicle: true },
    ],
  },
  {
    id: 'sergeant_captain', when: [CITY, { alive: 'ambitious' }, { alive: 'captain' }], weight: 5, once: true,
    choices: [
      { id: 'aldric', effects: [{ leave: 'captain' }, { moodOf: 'ambitious', add: 20 }, { flag: 'aldric_loyal', set: true }], chronicle: true },
      {
        id: 'bertrand', chronicle: true,
        effects: [{ grudge: 1 }, { when: [{ grudge: 2 }], then: [{ leave: 'ambitious' }, { flag: 'aldric_brigand', set: true }], otherwise: [{ moodOf: 'ambitious', add: -20 }] }],
      },
      // his pay, each season while he serves (M6)
      { id: 'lieutenant', effects: [{ rent: 'lieutenant', gold: -10, of: 'ambitious' }, { moodOf: 'ambitious', add: 10 }, { moodOf: 'captain', add: 5 }, { flag: 'aldric_lieutenant', set: true }] },
    ],
  },
  {
    id: 'conspiracy', when: [CITY, { alive: 'ambitious' }, { grudge: 2 }], weight: 4, once: true,
    choices: [
      { id: 'arrest', effects: [{ leave: 'ambitious' }, { leave: 'random' }, { leave: 'random' }, { leave: 'random' }, { mood: -5 }, { grudge: -99 }], chronicle: true },
      { id: 'offer', requires: [{ res: 'gold', gte: 50 }], effects: [{ res: 'gold', add: -50 }, { grudge: -99 }, { moodOf: 'ambitious', add: 30 }, { flag: 'aldric_second', set: true }], chronicle: true },
      { id: 'nothing', effects: [{ crown: 'ambitious' }, { grudge: -99 }, { mood: -5 }], chronicle: true },
    ],
  },
  // ---- Mahaut: what is built well bears your name after you
  // her work: a bridge of stone for the grandchildren, or of wood at once (the flood takes it, at the bourg)
  {
    id: 'mahaut_bridge', when: [V, { alive: 'carpenter' }, { minDay: 96 }], weight: 3, once: true,
    choices: [
      { id: 'stone', effects: [{ unlock: 'bridge' }, { moodOf: 'carpenter', add: 15 }], chronicle: true },
      { id: 'wood', effects: [{ moodOf: 'carpenter', add: -5 }] }, // the wooden bridge needs no story (Axel, 02/12)
      { id: 'none', effects: [{ moodOf: 'carpenter', add: -15 }] },
    ],
  },
  {
    id: 'flood', when: [B, { built: 'woodbridge' }, { season: [0] }], weight: 4, once: true,
    choices: [
      { id: 'stone', effects: [{ ruin: 'woodbridge' }, ...dead(1), { unlock: 'bridge' }, { moodOf: 'carpenter', add: 10 }], chronicle: true },
      { id: 'wood', effects: [{ ruin: 'woodbridge' }, ...dead(1)], chronicle: true },
    ],
  },
  // her last work: the spire of the stone church; she wants to lay the last stone herself
  {
    id: 'spire', when: [CITY, { built: 'church' }, { alive: 'carpenter' }, { flag: 'spire', is: false }], weight: 3, once: true,
    choices: [
      {
        id: 'climb', requires: [{ res: 'gold', gte: 100 }, { res: 'ashlar', gte: 40 }], chronicle: true,
        effects: [{ res: 'gold', add: -100 }, { res: 'ashlar', add: -40 }, { flag: 'spire', set: true }, { chance: 0.5, then: [{ mood: 5 }, { moodOf: 'carpenter', add: 20 }], otherwise: [{ kill: 'carpenter' }, { mood: -3 }] }],
      },
      { id: 'apprentice', requires: [{ res: 'gold', gte: 100 }, { res: 'ashlar', gte: 40 }], effects: [{ res: 'gold', add: -100 }, { res: 'ashlar', add: -40 }, { flag: 'spire', set: true }, { moodOf: 'carpenter', add: -20 }], chronicle: true },
      { id: 'none', effects: [{ moodOf: 'carpenter', add: -10 }] },
    ],
  },
  {
    id: 'mahaut_apprentice', when: [B, { alive: 'carpenter' }], weight: 2, once: true,
    choices: [
      { id: 'garin', requires: [{ alive: 'rogue' }], effects: [{ flag: 'garin_mason', set: true }, { flag: 'mahaut_heir', set: true }, { moodOf: 'carpenter', add: 10 }, { moodOf: 'rogue', add: 20 }], chronicle: true },
      { id: 'burgher', effects: [{ res: 'gold', add: 20 }, { flag: 'mahaut_heir', set: true }, { moodOf: 'carpenter', add: 5 }] },
      { id: 'nobody', effects: [{ moodOf: 'carpenter', add: -10 }] },
    ],
  },
  // ---- Anselme: what is sown in the children is reaped in the grown-ups
  // the hospice he asked for (a promise kept, if it was made at the friar's recall)
  {
    id: 'hospice', when: [B, { alive: 'friar' }], weight: 3, once: true,
    choices: [
      { id: 'tax', effects: [{ voice: 'guilds', add: -15 }, { voice: 'church', add: 10 }, { voice: 'commons', add: 10 }, { unlock: 'hospice' }, { res: 'gold', add: 60 }, { mood: -2 }, { moodOf: 'friar', add: 15 }, { flag: 'hospice_promise', set: false }], chronicle: true },
      { id: 'purse', effects: [{ voice: 'church', add: 10 }, { voice: 'commons', add: 10 }, { unlock: 'hospice' }, { moodOf: 'friar', add: 15 }, { flag: 'hospice_promise', set: false }], chronicle: true },
      { id: 'refuse', effects: [{ voice: 'church', add: -10 }, { voice: 'commons', add: -10 }, { moodOf: 'friar', add: -20 }, { when: [{ flag: 'hospice_promise', is: true }], then: [{ mood: -2 }] }] },
    ],
  },
  // the school's children grown: one of them, a clerk, keeps the town's parchments (M7)
  {
    id: 'school_children', when: [CITY, { school: true }, { alive: 'friar' }], weight: 3, once: true,
    choices: [
      { id: 'hire', effects: [{ flag: 'clerk', set: true }, { moodOf: 'friar', add: 15 }], chronicle: true },
      { id: 'decline', effects: [{ moodOf: 'friar', add: -5 }] },
    ],
  },
  {
    id: 'friar_recall', when: [V, { alive: 'friar' }, { alive: 'priest' }, { belowRank: 'city' }], weight: 3, once: true,
    choices: [
      { id: 'go', effects: [{ leave: 'friar' }, { flag: 'school', set: false }, { moodOf: 'priest', add: 5 }], chronicle: true },
      { id: 'pay', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { moodOf: 'priest', add: -10 }, { moodOf: 'friar', add: 10 }], chronicle: true },
      { id: 'hospice', effects: [{ flag: 'hospice_promise', set: true }, { moodOf: 'friar', add: 5 }], chronicle: true },
    ],
  },
  // ---- Guérin: distrust costs more than trust (his first day of doubt: miller_flour)
  {
    id: 'famine_trusted', when: [V, { alive: 'miller' }, { flag: 'miller_trusted', is: true }, { flag: 'famine', is: false }, { weather: ['drought'] }], weight: 5, once: true,
    choices: [
      { id: 'thank', effects: [{ res: 'food', add: 40 }, { moodOf: 'miller', add: 10 }, { mood: 3 }, famine], chronicle: true },
      { id: 'pay', requires: [{ res: 'gold', gte: 15 }], effects: [{ res: 'food', add: 40 }, { res: 'gold', add: -15 }, { moodOf: 'miller', add: 20 }, famine] },
    ],
  },
  {
    id: 'famine_weighed', when: [V, { alive: 'miller' }, { flag: 'miller_weighed', is: true }, { flag: 'famine', is: false }, { weather: ['drought'] }], weight: 5, once: true,
    choices: [
      { id: 'buy', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { res: 'food', add: 40 }, famine] },
      { id: 'seize', effects: [{ res: 'food', add: 40 }, { moodOf: 'miller', add: -30 }, { mood: -3 }, famine], chronicle: true },
      { id: 'refuse', effects: [{ mood: -3 }, famine] },
    ],
  },
  {
    id: 'famine_fined', when: [V, { alive: 'miller' }, { flag: 'miller_fined', is: true }, { flag: 'famine', is: false }, { weather: ['drought'] }], weight: 5, once: true,
    choices: [
      { id: 'neighbor', requires: [{ res: 'gold', gte: 50 }], effects: [{ res: 'gold', add: -50 }, { res: 'food', add: 40 }, famine] },
      { id: 'swallow', effects: [{ mood: -3 }, famine], chronicle: true },
    ],
  },
  // the banal mill: Thibaut's idea, Guérin's temptation; écus each season against a lasting grumble (M6)
  {
    id: 'banal_mill', when: [B, { alive: 'miller' }, { built: 'mill' }], weight: 3, once: true,
    choices: [
      { id: 'impose', effects: [{ voice: 'commons', add: -15 }, { rent: 'banal', gold: 12 }, { flag: 'banal', set: true }, { moodOf: 'miller', add: 15 }], chronicle: true },
      { id: 'small', effects: [{ voice: 'commons', add: -5 }, { rent: 'banal', gold: 5 }, { moodOf: 'miller', add: 5 }] },
      { id: 'refuse', effects: [{ voice: 'commons', add: 5 }, { moodOf: 'miller', add: -10 }] },
    ],
  },
  // her secret: a steel that does not break (M7)
  {
    id: 'steel_secret', when: [B, { alive: 'smith' }, { built: 'forge' }], weight: 2, once: true,
    choices: [
      { id: 'keep', effects: [{ flag: 'steel', set: true }, { moodOf: 'smith', add: 10 }], chronicle: true },
      { id: 'guild', effects: [{ res: 'gold', add: 120 }, { flag: 'guild_monopoly', set: true }, { moodOf: 'smith', add: -10 }] },
      { id: 'king', effects: [{ relation: 'lord', add: 20 }, { flag: 'steel_shared', set: true }], chronicle: true },
    ],
  },
  {
    id: 'mill_heir', when: [CITY, { alive: 'miller' }], weight: 2, once: true,
    choices: [
      { id: 'support', effects: [{ moodOf: 'miller', add: -10 }, { flag: 'miller_son_clerk', set: true }, { mood: 2 }], chronicle: true },
      { id: 'force', effects: [{ moodOf: 'miller', add: 10 }, { later: 'mill_son_gone', days: 48 }] },
    ],
  },
  {
    id: 'mill_son_gone', when: [{ alive: 'miller' }], weight: 0, forced: true,
    choices: [{ id: 'accept', effects: [{ moodOf: 'miller', add: -20 }], chronicle: true }],
  },
  // ---- Ysabeau: iron obeys whoever pays for it; what you have it do, you answer for
  {
    id: 'king_order', when: [B, { alive: 'smith' }], weight: 2, once: true,
    choices: [
      { id: 'forge', requires: [{ res: 'iron', gte: 10 }], effects: [{ res: 'iron', add: -10 }, { res: 'gold', add: 60 }, { relation: 'lord', add: 15 }, { later: 'lances_turned', days: 48 }], chronicle: true },
      { id: 'refuse', effects: [{ relation: 'lord', add: -20 }, { moodOf: 'smith', add: 15 }], chronicle: true },
      {
        id: 'bad', requires: [{ res: 'iron', gte: 4 }],
        effects: [{ res: 'iron', add: -4 }, { res: 'gold', add: 60 }, { relation: 'lord', add: 10 }, { chance: 0.5, then: [{ later: 'bad_lances_found', days: 32 }] }],
      },
    ],
  },
  {
    id: 'lances_turned', when: [{ alive: 'smith' }], weight: 0, forced: true,
    choices: [{ id: 'grieve', effects: [{ moodOf: 'smith', add: -20 }, { mood: -3 }] }],
  },
  {
    id: 'bad_lances_found', when: [], weight: 0, forced: true,
    choices: [{ id: 'endure', effects: [{ relation: 'lord', add: -30 }, { moodOf: 'smith', add: -5 }], chronicle: true }],
  },
  // ---- Bérenger: a pious lie is still a lie (the relic: priest_relic; the coronation: rank_kingdom)
  {
    id: 'fake_relic', when: [B, { flag: 'relic', is: true }, { alive: 'priest' }, { alive: 'merchant' }], weight: 3, once: true,
    choices: [
      { id: 'secret', effects: [{ voice: 'church', add: 5 }, { flag: 'relic_lie', set: true }, { moodOf: 'priest', add: 5 }] },
      { id: 'truth', effects: [{ voice: 'church', add: -15 }, { voice: 'commons', add: 5 }, { flag: 'relic', set: false }, { moodOf: 'priest', add: -30 }, { mood: 2 }, { flag: 'honest', set: true }], chronicle: true },
      { id: 'priest', effects: [{ voice: 'church', add: 10 }, { flag: 'relic_lie', set: true }, { moodOf: 'priest', add: 10 }, { moodOf: 'friar', add: -15 }] },
    ],
  },
  {
    id: 'canon', when: [CITY, { alive: 'priest' }], weight: 2, once: true,
    choices: [
      { id: 'let', effects: [{ voice: 'church', add: 5 }, { leave: 'priest' }, { relation: 'lord', add: 15 }, { flag: 'canon_friend', set: true }], chronicle: true },
      { id: 'keep', effects: [{ voice: 'church', add: -10 }, { moodOf: 'priest', add: -25 }] },
    ],
  },
  // ---- Lambert: trust is the only coin that keeps its value (his loan: merchant_repay)
  {
    id: 'snow_peddler', when: [{ season: [3] }, { belowRank: 'village' }, { minDay: 16 }], weight: 4, once: true,
    choices: [
      { id: 'welcome', requires: [{ res: 'food', gte: 10 }], effects: [{ res: 'food', add: -10 }, { flag: 'lambert_debt', set: true }], chronicle: true },
      { id: 'send', effects: [{ flag: 'lambert_cold', set: true }] },
    ],
  },
  {
    id: 'lambert_ruin', when: [B, { alive: 'merchant' }, { flag: 'garin_guard', is: false }], weight: 2, once: true,
    choices: [
      {
        id: 'guarantee', requires: [{ res: 'gold', gte: 40 }], chronicle: true,
        effects: [{ res: 'gold', add: -40 }, { chance: 0.6, then: [{ later: 'lambert_rises', days: 32 }], otherwise: [{ leave: 'merchant' }, { market: 0.9 }] }],
      },
      { id: 'sink', effects: [{ leave: 'merchant' }, { market: 0.9 }], chronicle: true },
      { id: 'buy', effects: [{ leave: 'merchant' }, { res: 'gold', add: 40 }, { mood: -4 }, { flag: 'greedy', set: true }], chronicle: true },
    ],
  },
  {
    id: 'lambert_rises', when: [{ alive: 'merchant' }], weight: 0, forced: true,
    choices: [{ id: 'welcome', effects: [{ res: 'gold', add: 80 }, { moodOf: 'merchant', add: 20 }, { flag: 'lambert_partner', set: true }, { rent: 'lambert', gold: 10, of: 'merchant' }], chronicle: true }],
  },
  // the hanse: the league of the merchant towns (M5)
  {
    id: 'hanse', when: [CITY, { alive: 'merchant' }], weight: 3, once: true,
    choices: [
      { id: 'join', effects: [{ hanse: 'join' }, { relation: 'lord', add: -25 }, { moodOf: 'merchant', add: 20 }, { voice: 'guilds', add: 10 }], chronicle: true },
      { id: 'secret', effects: [{ hanse: 'secret' }, { moodOf: 'merchant', add: 10 }], chronicle: true },
      { id: 'refuse', effects: [{ relation: 'lord', add: 5 }, { moodOf: 'merchant', add: -15 }] },
    ],
  },
  {
    id: 'hanse_found', when: [{ flag: 'hanse_secret', is: true }], weight: 0, forced: true,
    choices: [{ id: 'endure', effects: [{ relation: 'lord', add: -40 }, { flag: 'hanse_secret', set: false }, { later: 'lord_punitive', days: 8 }], chronicle: true }],
  },
  {
    id: 'hanse_privilege', when: [{ rank: 'kingdom' }, { flag: 'hanse', is: true }, { alive: 'merchant' }], weight: 3, once: true,
    choices: [
      { id: 'grant', effects: [{ res: 'gold', add: 200 }, { voice: 'guilds', add: -10 }, { moodOf: 'merchant', add: 10 }], chronicle: true },
      { id: 'refuse', effects: [{ moodOf: 'merchant', add: -15 }, { voice: 'guilds', add: 5 }] },
    ],
  },
  // ---- Garin: the rope feeds nobody (the thief: events.ts; the ford: brigands)
  {
    id: 'old_companions', when: [V, { alive: 'rogue' }], weight: 3, once: true,
    choices: [
      { id: 'trust', effects: [{ flag: 'garin_loyal', set: true }, { flag: 'garin_ally', set: true }, { moodOf: 'rogue', add: 15 }, { mood: 2 }], chronicle: true },
      { id: 'watch', effects: [{ leave: 'rogue' }, { flag: 'garin_band', set: true }], chronicle: true },
      { id: 'fight', effects: [{ battle: 'brigands', then: [{ mood: 3 }, { moodOf: 'rogue', add: 5 }], otherwise: [...dead(1), { mood: -3 }] }] },
    ],
  },
  {
    id: 'royal_convoy', when: [CITY, { flag: 'garin_band', is: true }, { flag: 'garin_guard', is: false }], weight: 2, once: true,
    choices: [
      { id: 'join', effects: [{ res: 'gold', add: 150 }, { chance: 0.3, then: [{ relation: 'lord', add: -30 }, { later: 'lord_punitive', days: 8 }] }], chronicle: true },
      { id: 'warn', effects: [{ flag: 'garin_band', set: false }, { flag: 'garin_dead', set: true }, { relation: 'lord', add: 15 }], chronicle: true },
      { id: 'silent', effects: [{ relation: 'lord', add: -10 }] },
    ],
  },
  // ---- Thibaut: the king's servants are men; what you make of them, they give back (the envoy: lord_envoy)
  {
    id: 'bailiff_deal', when: [V, { belowRank: 'city' }], weight: 3, once: true,
    choices: [
      { id: 'pay', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { flag: 'thibaut_deal', set: true }, { later: 'deal_found', days: 96 }], chronicle: true },
      { id: 'refuse', effects: [{ flag: 'thibaut_friend', set: true }] },
      { id: 'denounce', effects: [{ relation: 'lord', add: 15 }, { flag: 'thibaut_disgraced', set: true }], chronicle: true },
    ],
  },
  {
    id: 'deal_found', when: [{ flag: 'thibaut_deal', is: true }], weight: 0, forced: true,
    choices: [{ id: 'endure', effects: [{ relation: 'lord', add: -30 }, { flag: 'thibaut_deal', set: false }, { flag: 'thibaut_disgraced', set: true }], chronicle: true }],
  },
  {
    id: 'bailiff_flees', when: [B, { flag: 'thibaut_disgraced', is: true }, { flag: 'thibaut_fled', is: false }], weight: 4, once: true,
    choices: [
      { id: 'shelter', effects: [{ relation: 'lord', add: -20 }, { flag: 'thibaut_friend', set: true }, { flag: 'thibaut_advisor', set: true }, { flag: 'thibaut_fled', set: true }], chronicle: true },
      { id: 'deliver', effects: [{ relation: 'lord', add: 10 }, { flag: 'thibaut_fled', set: true }], chronicle: true },
    ],
  },
  // ---- Josse and the council (M4): the vote, then the mayor
  {
    id: 'council_vote', when: [B, { flag: 'council', is: true }], weight: 4, once: true,
    choices: [
      { id: 'accept', effects: [{ flag: 'council_votes', set: true }, { voice: 'guilds', add: 15 }], chronicle: true },
      { id: 'tax', effects: [{ flag: 'council_tax_vote', set: true }, { voice: 'guilds', add: 5 }] },
      { id: 'refuse', effects: [{ voice: 'guilds', add: -15 }, { flag: 'josse_opposition', set: true }] },
    ],
  },
  {
    id: 'mayor', when: [CITY, { flag: 'council', is: true }], weight: 3, once: true,
    choices: [
      { id: 'elect', effects: [{ flag: 'mayor_josse', set: true }, { voice: 'guilds', add: 10 }], chronicle: true },
      { id: 'refuse', effects: [{ voice: 'guilds', add: -20 }, { flag: 'josse_opposition', set: true }] },
      { id: 'stand', chronicle: true, effects: [{ when: [{ election: true }], then: [{ flag: 'mayor_chief', set: true }, { voice: 'commons', add: 5 }], otherwise: [{ flag: 'mayor_josse', set: true }, { voice: 'guilds', add: -10 }] }] },
    ],
  },
  // ---- Josse: a freedom granted becomes a right (the monopoly: guild_privilege)
  {
    id: 'guild_door', when: [B, { flag: 'guild_monopoly', is: true }], weight: 2, once: true,
    choices: [
      { id: 'break', effects: [{ voice: 'guilds', add: -20 }, { voice: 'commons', add: 10 }, { flag: 'guild_monopoly', set: false }, { mood: -3 }, { arrive: 3 }], chronicle: true },
      { id: 'keep', effects: [{ voice: 'guilds', add: 10 }, { voice: 'commons', add: -5 }, { res: 'gold', add: 15 }] },
    ],
  },
  // ---- Bertrand: a victory that is plundered is paid for twice
  {
    id: 'veterans', when: [CITY, { alive: 'captain' }], weight: 2, once: true,
    choices: [
      // a pension each season, for good (M6)
      { id: 'pay', effects: [{ voice: 'commons', add: 5 }, { rent: 'pensions', gold: -8 }, { mood: 3 }, { moodOf: 'captain', add: 15 }, { flag: 'pensions', set: true }], chronicle: true },
      { id: 'refuse', effects: [{ voice: 'commons', add: -5 }, { moodOf: 'captain', add: -15 }, { mood: -2 }] },
    ],
  },
];
