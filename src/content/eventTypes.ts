import type { Season } from '../sim/calendar';
import type { BuildingType, Rank, Resource, Role, Temper, Trait, TownKind, Weather } from '../sim/types';
import type { Voice } from '../sim/voices';

export type Cond =
  | { season: Season[] }
  | { minDay: number }
  | { res: Resource; gte?: number; lte?: number }
  | { flag: string; is: boolean }
  | { pop: { gte?: number; lte?: number } }
  | { mood: { gte?: number; lte?: number } }
  /** is: false = none of that type is standing (a choice with a built condition is hidden when it fails) */
  | { built: BuildingType; is?: boolean }
  /** at least that many free beds */
  | { freeBeds: number }
  /** an unfinished building site of that type ('any' = any site) */
  | { site: BuildingType | 'any' }
  /** is: false = that face is gone (dead, or left) */
  | { alive: Role; is?: boolean }
  | { rank: Rank }
  | { chiefTrait: Trait }
  | { sickAny: boolean }
  | { weather: Weather[] }
  | { lordRelation: { gte?: number; lte?: number } }
  | { vassal: boolean }
  | { lordTemper: Temper }
  /** our strength is at least the overlord's */
  | { outmatchOverlord: true }
  /** our strength is at least that of the village the event is about (a village of the domain) */
  | { villageWeaker: true }
  /** at least that many soldiers in town */
  | { soldiers: { gte: number } }
  /** the rank is still below that one */
  | { belowRank: Rank }
  /** a captain in town */
  | { captain: true }
  /** the village's wise woman: Ermengarde, or after her Bertille if she was her apprentice */
  | { wise: true }
  /** Aldric's grudge is at least that */
  | { grudge: number }
  /** the army marches on that town (a choice with it is hidden otherwise) */
  | { against: TownKind }
  /** the friar's school is open (its house standing, Anselme there) */
  | { school: boolean }
  /** the mayor's election is won (the trades and the commons pleased on the whole) */
  | { election: boolean };

export type Effect =
  | { res: Resource; add: number }
  /** happiness of everyone */
  | { mood: number }
  | { moodOf: Role; add: number }
  | { flag: string; set: boolean }
  /** follow-up event, same subject */
  | { later: string; days: number }
  | { kill: Role | 'subject' | 'random' }
  /** adult newcomers */
  | { arrive: number }
  | { leave: Role | 'subject' | 'random' }
  | { traitTo: Role | 'subject'; trait: Trait }
  | { cure: number }
  | { sicken: number }
  | { sickenRole: Role }
  | { buff: 'fastBuild' | 'chiefRest' | 'huntBan' | 'blessedFields' | 'feast'; days: number }
  /** the palisade is raised (or its site finished) in haste */
  | { mark: 'pillory' | 'gallows' | 'palisade' }
  | { chance: number; then: Effect[]; otherwise?: Effect[] }
  /** effects depending on the state when the choice is made */
  | { when: Cond[]; then: Effect[]; otherwise?: Effect[] }
  | { crown: Role | 'subject' }
  | { crownId: number }
  /** the regent rules until this child is 14 */
  | { regencyFor: number }
  /** the subject's education: a trait, once */
  | { educate: Trait }
  | { sendAway: 'subject' }
  | { comeBack: 'subject' }
  | { relation: 'lord' | 'neighbor'; add: number }
  | { relation: 'lord' | 'neighbor'; set: number }
  /** > 0: commons join the hamlet; < 0: land goes to the event's neighbour */
  | { land: number }
  | { landFromNeighbor: number }
  | { pillage: number }
  | { battle: 'neighbor' | 'lord' | 'brigands'; then: Effect[]; otherwise?: Effect[] }
  /** n lived-in homes burn down (ruins to rebuild) */
  | { fire: number }
  /** every price at the market is multiplied by this (a rival market) */
  | { market: number }
  | { vassal: boolean }
  | { ally: boolean }
  /** share: part of the tax paid (a plea heard by the lord) */
  | { tax: 'gold' | 'food'; share?: number }
  /** n ordinary adults go to the lord's war */
  | { levy: number }
  | { levyReturn: true }
  /** every child of the hamlet learns something (the friar's school) */
  | { teachChildren: Trait }
  /** the lord's letter: the hamlet becomes a village (and the neighbours take notice) */
  | { promote: 'village' }
  /** a notable of the village settles (miller, smith) */
  | { settle: 'miller' | 'smith' | 'priest' | 'merchant' | 'captain' | 'rogue' }
  /** Aldric's grudge grows (or, below zero, fades: never under 0) */
  | { grudge: number }
  /** half the soldiers (at least two) go to the king's war; their return, some dead, with booty; or écus instead */
  | { warLevy: true }
  | { warReturn: true }
  | { warFee: true }
  /** a stage of the campaign (see war.ts): its outcome decides the text */
  | { campaign: 'fast' | 'engines' | 'mercenaries' | 'charge' | 'hold' | 'ruse' | 'assault' | 'starve' | 'negotiate' | 'garin' | 'keys' | 'hero' }
  /** the enemy at our walls: held, or bought off */
  | { siegeDefense: 'hold' | 'ransom' | 'bell' }
  /** the town just taken: sacked, spared, or the soldiers paid a bonus (M3) */
  | { sack: 'pillage' | 'forbid' | 'bonus' }
  /** a town with a grudge risen against us: crushed (a battle), appeased, or let go */
  | { townRevolt: 'crush' | 'appease' | 'release' }
  /** the event's village: its happiness, its people */
  | { villageMood: number }
  | { villagePop: number }
  /** Ermengarde dies of her years; Bertille, if she learnt from her, takes her place */
  | { passOn: true }
  /** how the revolt of the event's village ends (see domain.ts) */
  | { village: 'crush' | 'concede' | 'release' }
  /** a building of the story enters the build menu (once, with a message) */
  | { unlock: BuildingType }
  /** écus each season (+ a rent, − a charge; 0 ends it), while that face is there */
  | { rent: string; gold: number; of?: Role }
  /** that building, standing, falls to ruin (the flood: a ruin to raise again at half its price) */
  | { ruin: BuildingType }
  /** the plague takes n ordinary villagers (one fewer with the hospice) */
  | { plague: number }
  /** an arbitration remembered by one of the bourg's voices (M4) */
  | { voice: Voice; add: number }
  /** into the hanse, in the open or in secret (M5) */
  | { hanse: 'join' | 'secret' };

export interface ChoiceDef {
  id: string;
  effects: Effect[];
  /** chiefTrait conditions hide the choice; the others only grey it out */
  requires?: Cond[];
  /** writes `chronicle.<event>.<choice>` to the chronicle */
  chronicle?: boolean;
}

export type SubjectKind = 'randomChild' | 'randomAdult' | 'chiefChild';

export interface EventDef {
  id: string;
  when: Cond[];
  weight: number;
  once?: boolean;
  /** days before it can come back (default 64) */
  cooldown?: number;
  /** never drawn at random: triggered by the game or by a follow-up */
  forced?: boolean;
  moral?: boolean;
  /** an offer to settle in the village: more frequent, and back sooner, when the people are happy */
  welcoming?: boolean;
  subject?: SubjectKind;
  /** the neighbouring village the event is about (drawn when it fires) */
  neighbor?: 'random' | 'hostile' | 'friendly' | 'ally' | 'overlord';
  /** about a village of the domain (one not in revolt, drawn at random) */
  village?: true;
  /** choices built from the state (succession) instead of `choices` */
  dynamic?: 'succession';
  choices: ChoiceDef[];
}
