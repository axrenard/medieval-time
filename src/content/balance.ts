// Balancing numbers (tune here, not in tests).
export const START_RESOURCES = { wood: 80, stone: 30, food: 150, gold: 30, tools: 15 };

/** Production per worker per day (farmers: see FARM_SEASON). Builders: work-days per day. */
/** Share of a farmer's yield by season (spring, summer, autumn, winter): early greens and beans in spring, nothing in winter. */
export const FARM_SEASON = [0.5, 1, 1, 0];
export const PROD = { woodcutter: 3, quarrier: 1.5, hunter: 2, farmer: 6, builder: 1, artisan: 0.5 };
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
export const HAPPY = { cemeteryX: 0.6, base: 50, fed: 10, hungry: -30, cold: -30, homeless: -20, chapel: 10, pious: 10, well: 5, perDeath: -5, maxMourning: -15 };
export const SICKNESS = { healerX: 0.7, daily: 0.002, coldX: 6, hungryX: 2, wellX: 0.5, recover: 0.15, death: 0.03 };
export const OLD_AGE = { from: 50, perYear: 0.0005 };
export const HUNGER_DEATH = { perDay: 0.03, max: 0.3 };
/** Chance per villager per day without firewood in winter (children and the old: x2). */
export const COLD_DEATH = { perDay: 0.025, frailX: 2, frailFrom: 60, frailUnder: 10 };
export const BIRTH = { chance: 0.25, minAge: 18, maxAge: 40, foodPerHead: 10, minHappiness: 40 };
export const DEPARTURE = { below: 20, chance: 0.5 };
/** Newcomers settle in a welcoming hamlet: free beds, food in store, good spirits. Up to 1 per 10 points of happiness above 45, at most 5 a season. */
export const NEWCOMERS = { freeBeds: 2, foodPerHead: 12, minHappiness: 55, perPoints: 10, max: 5 };
