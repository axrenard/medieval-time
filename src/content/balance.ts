// Balancing numbers (tune here, not in tests).
export const START_RESOURCES = { wood: 80, stone: 30, food: 150, gold: 30 };

/** Production per worker per day (farmers only in summer and autumn). Builders: work-days per day. */
export const PROD = { woodcutter: 3, quarrier: 1.5, hunter: 2, farmer: 5, builder: 1 };
export const FOOD_PER_ADULT = 1;
export const FOOD_PER_CHILD = 0.5;
/** Firewood per occupied hut per winter day. */
export const HEAT_PER_HUT = 2;
export const FOREST_RADIUS = 6;
