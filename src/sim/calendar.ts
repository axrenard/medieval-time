export const TICKS_PER_DAY = 30;
export const DAYS_PER_SEASON = 8;
export const SEASONS_PER_YEAR = 4;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS_PER_YEAR;

/** 0 printemps, 1 été, 2 automne, 3 hiver */
export type Season = 0 | 1 | 2 | 3;

export const dayOf = (tick: number) => Math.floor(tick / TICKS_PER_DAY);
export const seasonOf = (day: number) => (Math.floor(day / DAYS_PER_SEASON) % SEASONS_PER_YEAR) as Season;
export const yearOf = (day: number) => Math.floor(day / DAYS_PER_YEAR) + 1;
export const dayInSeason = (day: number) => (day % DAYS_PER_SEASON) + 1;
export const dayFraction = (tick: number) => (tick % TICKS_PER_DAY) / TICKS_PER_DAY;
export const isNight = (fraction: number) => fraction >= 0.75 || fraction < 0.05;
export const ageYears = (birthDay: number, day: number) => Math.floor((day - birthDay) / DAYS_PER_YEAR);
