// Balancing numbers (tune here, not in tests).
export const START_RESOURCES = { wood: 80, stone: 30, food: 150, gold: 30, tools: 15, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 };

/** Production per worker per day (farmers: see FARM_SEASON). Builders: work-days per day. */
/** Share of a farmer's yield by season (spring, summer, autumn, winter): early greens and beans in spring, nothing in winter. */
export const FARM_SEASON = [0.5, 1, 1, 0];
export const PROD = { woodcutter: 4, quarrier: 1.5, hunter: 3, farmer: 6, builder: 1, artisan: 0.5, shepherd: 2, weaver: 1, brewer: 2, miner: 1, smith: 1, baker: 2, mason: 1, furrier: 0.5, papermaker: 0.25 };
/** What the village workshops use for each unit they make. */
export const INPUTS = { weaver: { wool: 2 }, brewer: { food: 1.5 }, smith: { iron: 1, wood: 1 }, baker: { food: 1 }, mason: { stone: 2 }, furrier: { wool: 1, hide: 1 }, papermaker: { cloth: 2 } };
/**
 * The town's luxuries: hides from the hunters (per hunter and per day), furs and paper (per worker and per day; see PROD),
 * the notables' needs (per head and per day, each met or missed moves happiness), the keep's strength, the prison's cheer,
 * the notables' share of the burghers' tax.
 */
export const LUXURY = { hide: 0.3, furrier: 0.5, papermaker: 0.25, needs: { spice: 0.02, paper: 0.02, fur: 0.03 }, happy: 5, keep: 10, prison: 4, taxK: 2 };
/** Enlarging a stone house into a notables' hôtel (8 beds), in a town with spices, paper and furs in store. */
export const MANOR_COST = { ashlar: 40, gold: 40, tools: 4 };
/** Each guild hall (up to max) makes the workshops yield more for the same inputs. */
export const GUILD = { bonus: 0.1, max: 3 };
/** Without a working mill, the bakers bake half as much. */
export const NO_FLOUR = 0.5;
/** A staffed mill: fields within its radius yield more. */
export const MILL = { radius: 10, bonus: 1.3 };
/** A village wants more than a hamlet: cloth and beer, per person and per day; each need met or missed moves happiness. */
export const NEEDS = { cloth: 0.05, beer: 0.1, happy: 5, bread: 0.1 };
/** Enlarging a hut into a house (6 beds), in a village with cloth and beer in store. */
export const HOUSE_COST = { wood: 20, stone: 15, tools: 1 };
/** Enlarging a house into a burgher's stone house (8 beds), in a bourg with cloth, beer and bread in store. */
export const TOWNHOUSE_COST = { stone: 30, ashlar: 15, tools: 2 };
/** Clearing land (Axel, 02/12): what a tree and a rock give, and the work-days each takes. */
export const CLEARING = { wood: 1, stone: 1, treeDays: 0.25, rockDays: 0.5 };
/** Enlarging a storehouse into a great storehouse, in a town (Axel, 02/12). */
export const WAREHOUSE_COST = { wood: 30, ashlar: 20, tools: 3 };
/** What one tool takes at the workshop. */
export const TOOL_COST = { wood: 2, stone: 1 };
/** Fields blessed by the spring procession yield more for a year. */
export const BLESSED_FIELDS = 1.2;
export const FOOD_PER_ADULT = 1;
export const FOOD_PER_CHILD = 0.5;
/** Firewood per occupied hut per winter day. */
/** Wood a lived-in hut burns a day in winter (times the weather's heat factor). */
export const HEAT_PER_HUT = 1.5;
export const FOREST_RADIUS = 6;

/** cemeteryX: mourning is lighter when the dead rest in a cemetery. */
export const HAPPY = { cemeteryX: 0.6, base: 50, fed: 10, hungry: -30, cold: -30, homeless: -20, chapel: 10, well: 5, council: 3, church: 5, perDeath: -5, maxMourning: -15 };
export const SICKNESS = { healerX: 0.7, daily: 0.002, coldX: 6, hungryX: 2, wellX: 0.5, recover: 0.15, death: 0.03 };
export const OLD_AGE = { from: 50, perYear: 0.0005 };
export const HUNGER_DEATH = { perDay: 0.03, max: 0.3 };
/** Chance per villager per day without firewood in winter (children and the old: x2). */
export const COLD_DEATH = { perDay: 0.025, frailX: 2, frailFrom: 60, frailUnder: 10 };
export const BIRTH = { chance: 0.25, minAge: 18, maxAge: 40, foodPerHead: 10, minHappiness: 40 };
export const DEPARTURE = { below: 20, chance: 0.5 };
/** Newcomers settle in a welcoming hamlet: free beds, food in store, good spirits. Up to 1 per 10 points of happiness above 45, at most 5 a season. */
export const NEWCOMERS = { freeBeds: 2, foodPerHead: 12, minHappiness: 55, perPoints: 10, max: 5 };
/** After each winter, a hamlet doing well (happy enough, nobody hungry) is sure to draw some: 3, one more per 10 points above 55, as beds allow. */
export const SPRING_NEWCOMERS = { base: 3 };
/** Aldric stirs up a revolt after `days` days of average happiness below `below`. */
export const REVOLT = { below: 25, days: 8 };
