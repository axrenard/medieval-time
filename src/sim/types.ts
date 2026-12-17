import type { GameMap } from './map';
import type { CourtLink } from './court';
import type { Arms } from '../content/arms';
import type { Reign } from './lineage';

export const SAVE_VERSION = 3;

export type Resource = 'wood' | 'stone' | 'food' | 'gold' | 'tools'
  // the village's goods
  | 'wool' | 'cloth' | 'beer' | 'iron'
  // the bourg's goods: bread, cut stone (ashlar)
  | 'bread' | 'ashlar'
  // the town's goods: hides (the hunters'), furs, paper, spices (bought only)
  | 'hide' | 'fur' | 'paper' | 'spice';
export const RESOURCES: Resource[] = ['wood', 'stone', 'food', 'gold', 'tools', 'wool', 'cloth', 'beer', 'iron', 'bread', 'ashlar', 'hide', 'fur', 'paper', 'spice'];
/** Shown in the top bar; the goods are in the Village page. */
export const MAIN_RESOURCES: Resource[] = ['wood', 'stone', 'food', 'gold', 'tools'];
export const GOODS: Resource[] = ['wool', 'cloth', 'beer', 'iron', 'bread', 'ashlar', 'hide', 'fur', 'paper', 'spice'];
/** The bourg's goods (hidden before). */
export const BOURG_GOODS: Resource[] = ['bread', 'ashlar'];
/** The town's goods (hidden before). */
export const CITY_GOODS: Resource[] = ['hide', 'fur', 'paper', 'spice'];
export type BuildingType = 'council' | 'hut' | 'storehouse' | 'field' | 'hunter' | 'woodcutter' | 'quarry' | 'well' | 'chapel'
  // marks left by the story, never built by the player
  | 'cemetery' | 'pillory' | 'gallows'
  // fertilising a patch of grass (the site disappears once the soil is turned), a watchtower for guards
  | 'fertilize' | 'tower'
  // the workshop (tools), the palisade (once), the village square in front of the town hall (never built by the player)
  | 'workshop' | 'palisade' | 'square'
  // the gate of the palisade (or of the stone wall), where the trail from the royal road comes into the land: its site
  | 'gate'
  // the village: pasture, weaver, brewery, mine, forge, mill, and the house (a hut enlarged)
  | 'pasture' | 'weaver' | 'brewery' | 'mine' | 'forge' | 'mill' | 'house'
  // the bourg: bakery, stonecutter, guild hall, stone church, stone wall (all around the land, like the palisade)
  | 'bakery' | 'stonecutter' | 'guild' | 'church' | 'wall'
  // the burghers' stone house (built, or a house enlarged in a bourg)
  | 'townhouse'
  // by the royal road: the old relay (an inn once restored), the market hall; on the river, the port
  | 'relay' | 'hall' | 'port'
  // the town: furrier, paper mill (by the river), the notables' hôtel, keep, prison, barracks, arsenal
  | 'furrier' | 'papermill' | 'manor' | 'keep' | 'prison' | 'barracks' | 'arsenal'
  // a town's storehouse enlarged (never placed directly)
  | 'warehouse'
  // the story's buildings, unlocked by an event (Axel, 02/12): the friar's school, a bridge of stone or of wood, the hospice, the hero's statue
  | 'school' | 'bridge' | 'woodbridge' | 'hospice' | 'statue'
  // clearing a square of land of its trees and rocks (Axel, 02/12): a site that leaves grass behind
  | 'clear1' | 'clear2' | 'clear3' | 'clear4';
export type Job = 'builder' | 'farmer' | 'hunter' | 'woodcutter' | 'quarrier' | 'artisan' | 'guard'
  | 'shepherd' | 'weaver' | 'brewer' | 'miner' | 'smith' | 'miller'
  | 'baker' | 'mason'
  // the town's trades
  | 'furrier' | 'papermaker' | 'soldier';
export type Trait =
  // from the education of the chief's children (no character traits)
  | 'lettered' | 'seasoned' | 'courtly' | 'woodwise';
export type Weather = 'normal' | 'rain' | 'drought' | 'good' | 'snow' | 'bitter' | 'mild';
export type Role = 'chief' | 'elder' | 'ambitious' | 'carpenter' | 'friar'
  // the village's notables, who come with the mill and the forge
  | 'miller' | 'smith'
  // the village's priest, who comes with the lord's letter
  | 'priest'
  // the bourg's merchant, who comes with the market
  | 'merchant'
  // the town's captain, who comes with the arsenal
  | 'captain'
  // Bertille: a girl of the hamlet, Ermengarde's apprentice, the healer after her
  | 'healer'
  // Garin the one-eyed, the grain thief, when he was given a place in the village
  | 'rogue';
export type Rank = 'hamlet' | 'village' | 'bourg' | 'city' | 'kingdom';
/** Ranks in order: a condition "village" also holds for a bourg. */
export const RANKS: Rank[] = ['hamlet', 'village', 'bourg', 'city', 'kingdom'];
export const atLeast = (rank: Rank, min: Rank) => RANKS.indexOf(rank) >= RANKS.indexOf(min);
export type Temper = 'greedy' | 'pious' | 'warlike' | 'friendly' | 'fair';

/** The towns of the kingdom, beyond the map (from the rank of town): a merchant port, a fortress by the frontier, a mining town, the capital. */
export type TownKind = 'port' | 'fort' | 'mine' | 'capital';
export type TownStatus = 'free' | 'tribute' | 'dominated';
/** A town, summed up like the neighbours (no economy of its own). */
export interface Town {
  kind: TownKind; name: string; relation: number; strength: number; wealth: number; status: TownStatus;
  /** the day it began to pay tribute */
  tributeSince?: number;
  /** its grudge (M3): 1 taken by force, 2 sacked; it rises when held down too long without a new conquest */
  resent?: number;
  /** its tribute, more or less than usual: x0.75 sacked, x1.25 spared */
  tributeK?: number;
  /** the day it was last appeased (the wait for its revolt starts again) */
  calmed?: number;
  /** action -> day it becomes possible again */
  cooldowns: Record<string, number>;
}
/** The villages of the town's domain, beyond the map: what each pays, how it is ruled. */
export type VillageTax = 'low' | 'normal' | 'high';
export type VillageYield = 'gold' | 'wood' | 'stone' | 'food';
export type VillageWork = 'mill' | 'chapel' | 'palisade';
export interface DomainVillage {
  id: number; name: string;
  /** its place on the kingdom map (0..5; the absorbed neighbours on 0..2) */
  site: number;
  origin: 'neighbor' | 'founded';
  pop: number; mood: number; tax: VillageTax; yields: VillageYield; built: VillageWork[];
  /** a townsman sent to govern it (kept whole: he comes back when recalled) */
  provost: Villager | null;
  /** men gone to work on the town's sites (workers) or to arms (soldiers), until that day */
  requisition?: { men: number; until: number; kind?: 'workers' | 'soldiers' };
  revolt?: boolean;
  /** the light tax promised to end a revolt, until that day */
  concession?: number;
  /** action -> day it becomes possible again */
  cooldowns: Record<string, number>;
}
/** The kingdom seen from the town: its towns, the realm beyond the frontier, the villages of the domain. */
export interface Kingdom {
  since: number; foreign: string; towns: Town[];
  villages: DomainVillage[];
  /** a village lost in revolt: its site is free again on that day */
  lostSites?: Record<number, number>;
  /** the id the next founded village takes (ids are never reused: events may still name a village released) */
  nextVillage?: number;
  caravans: Caravan[];
  /** the army in the field against a town */
  campaign?: { town: TownKind; depart: number; arrive: number; villageMen: number; bonus: number; k: number; stage: 'march' | 'battle' | 'siege' };
  /** a town beaten us back, now marching on our walls */
  besieger?: TownKind;
  /** the hanse's two far towns, once in the league: on an island at sea, in the realm beyond the frontier (no trade yet) */
  hanse?: { island: string; foreign: string; realm?: string };
  /** the day of the last town taken (the others keep quiet a while) */
  lastConquest?: number;
  /** the town just taken, that the soldiers want to sack; a town with a grudge, risen against us */
  sack?: TownKind;
  rebel?: TownKind;
}
/** A caravan to a town (lots of each good to sell and to buy; gold: what the sales will bring; escort: the men at arms riding with it). */
export interface Caravan {
  id: number; town: TownKind; route: 'road' | 'river';
  sell: Partial<Record<Exclude<Resource, 'gold'>, number>>; buy: Partial<Record<Exclude<Resource, 'gold'>, number>>;
  gold: number; escort: number[];
  depart: number; arrive: number; back: number;
  /** rolled when it reaches the town */
  robbed?: boolean;
}

/** steward: first day the lord's steward deals again (once a season). */
export interface Lord {
  name: string; temper: Temper; relation: number; steward?: number;
  /** the day serfs can be bought free from him again */
  serfs?: number;
}

/** A neighbouring village, summed up (no economy of its own). */
export interface Neighbor {
  id: number; name: string; chief: string; temper: Temper; relation: number;
  strength: number; pop: number; wealth: number; allied: boolean;
  /** joined to our village: by union (a close ally) or by conquest */
  absorbed?: 'union' | 'conquest';
  /** action -> day it becomes possible again */
  cooldowns: Record<string, number>;
}

export interface Building { id: number; type: BuildingType; x: number; y: number; built: boolean; progress: number; graves?: number; ruined?: boolean; rebuilt?: boolean;
  /** the work-days this site needs, when not its kind's own (the palisade: by the length of the border) */
  work?: number;
  /** a bridge: the way it goes from its bank (dx, dy) and how many tiles to the other bank (len) */
  span?: { dx: number; dy: number; len: number } }

export interface Villager {
  id: number; name: string; sex: 'f' | 'm'; birthDay: number; traits: Trait[];
  sick: boolean; hungerDays: number; happiness: number; home: number | null;
  job: Job | null; work: number | null; workDist: number;
  role: Role | null; spouse: number | null; parents: number[]; educated: boolean;
  /** away at war: the day this soldier comes home */
  levy?: number;
  /** riding with that caravan */
  caravan?: number;
  /** a soldier away at the king's war (comes back with `levy`) */
  war?: boolean;
  /** a soldier marching with the town's campaign */
  campaign?: boolean;
  /** a notable's role, kept while they hold the chief's staff (a regent) */
  formerRole?: Role | null;
  /** at the court of kings: our ambassador, a child raised at a friend's court, a soldier of the council's war */
  embassy?: boolean;
  ward?: boolean;
  crusade?: boolean;
}

export interface Alert { key: string; params?: Record<string, string | number>; day: number }

export interface PendingEvent {
  id: string;
  subject: number | null;
  /** chosen, waiting for the player to read the result */
  choice: string | null;
  outcome: 'then' | 'else' | null;
  /** the neighbouring village the event is about */
  neighbor: number | null;
  /** names as they were when the choice was made (someone may have died since) */
  params?: Record<string, string>;
  /** the village of the domain the event is about */
  village?: number;
}

export interface ChronicleEntry { day: number; key: string; params?: Record<string, string | number> }

export interface GameState {
  version: number; seed: number; rng: number; tick: number; map: GameMap;
  res: Record<Resource, number>; buildings: Building[]; villagers: Villager[]; nextId: number;
  jobTargets: Record<Job, number>; weather: Weather; today: { hungry: boolean; cold: boolean; unclothed?: boolean; thirsty?: boolean; breadless?: boolean; unspiced?: boolean; paperless?: boolean; furless?: boolean; unarmed?: boolean };
  /** days on which villagers died (kept for 8 days) */
  recentDeaths: number[];
  alerts: Alert[];
  hamletName: string;
  rank: Rank;
  flags: Record<string, boolean>;
  /** écus earned (+) or paid (−) each season by a choice of the story; of: only while that face is there */
  rents?: Record<string, { gold: number; of?: Role }>;
  /** the three voices of the bourg (M4): the Church, the trades, the commons, 0..100 (none yet: 50 each) */
  voices?: Record<'church' | 'guilds' | 'commons', number>;
  /** Aldric's hidden grudge: what he was refused, all game long (none = 0) */
  grudge?: number;
  /** the crier sent round the towns: how many times, and the day he can go again */
  crier?: { calls: number; next: number };
  /** the faubourg along the royal road: since when, its houses, the plot of land it gave; n: the second one (none = the first) */
  faubourg?: { since: number; houses: number; houseIds: number[]; plot: { x: number; y: number; w: number; h: number }; n?: number };
  buffs: { id: string; until: number }[];
  events: {
    pending: PendingEvent | null;
    /** event id -> last day it fired */
    history: Record<string, number>;
    scheduled: { day: number; id: string; subject: number | null; neighbor: number | null; village?: number }[];
    lastRandomDay: number;
  };
  chronicle: ChronicleEntry[];
  tutorial: { step: number; skipped: boolean };
  lowMoodDays: number;
  ended: boolean;
  /** the chief who just died, until the succession is settled */
  lateChief: number | null;
  /** villagers away for a while (a page at the lord's court) */
  away: Villager[];
  /** this winter's deaths, for the chronicle */
  winterDeaths: { total: number; cold: number };
  lord: Lord;
  neighbors: Neighbor[];
  /** id of the neighbour the hamlet is a vassal of */
  vassalOf: number | null;
  /** bumped each time the territory changes (the view redraws the border) */
  territoryRev: number;
  /** first day each way of gaining land is possible again (village and beyond) */
  landWait?: { clear?: number; buy?: number };
  /** bumped when terrain changes (land fertilised): the view redraws the ground */
  terrainRev?: number;
  /** the bourg's market: price factor of each good (1 = usual), écus earned since the lord's last tax */
  market?: { prices: Partial<Record<Resource, number>>; sales: number };
  /** the tax the bourg's burghers pay each season */
  taxRate?: TaxRate;
  /** the day the village became a bourg */
  bourgDay?: number;
  /** the kingdom beyond the map, from the rank of town */
  kingdom?: Kingdom;
  /** the court of kings this game belongs to (friends' games, through the server) */
  court?: CourtLink;
  stats: GameStats;
  /** the house's coat of arms, its name (by default the hamlet's), its chiefs one by one */
  arms?: Arms;
  house?: string;
  lineage?: Reign[];
}

export type TaxRate = 'none' | 'low' | 'normal' | 'high';

/** What a game keeps for the achievements that look back over it (clean: counted since the founding, not an older save). */
export interface GameStats {
  clean: boolean; minMood: number; hungryDays: number; coldDeaths: number;
  raids: number; revolts: number; spiceBought: number; caravans: number; successions: number;
}

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
