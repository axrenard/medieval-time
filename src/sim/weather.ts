import type { Season } from './calendar';
import type { Rng } from './rng';
import type { Weather } from './types';

const TABLE: Record<Season, [Weather, number][]> = {
  0: [['rain', 0.4], ['normal', 0.5], ['good', 0.1]],
  1: [['drought', 0.2], ['normal', 0.6], ['good', 0.2]],
  2: [['rain', 0.4], ['normal', 0.5], ['good', 0.1]],
  3: [['snow', 0.5], ['bitter', 0.2], ['mild', 0.3]],
};

export function drawWeather(season: Season, rng: Rng): Weather {
  let r = rng.next();
  for (const [w, p] of TABLE[season]) if ((r -= p) < 0) return w;
  return TABLE[season][TABLE[season].length - 1][0];
}

export const WEATHER_EFFECTS: Record<Weather, { farm: number; heat: number; mood: number }> = {
  normal: { farm: 1, heat: 1, mood: 0 },
  rain: { farm: 1.1, heat: 1, mood: -2 },
  drought: { farm: 0.5, heat: 1, mood: -5 },
  good: { farm: 1.3, heat: 1, mood: 5 },
  snow: { farm: 0, heat: 1.25, mood: 0 },
  bitter: { farm: 0, heat: 1.6, mood: -5 },
  mild: { farm: 0, heat: 0.7, mood: 2 },
};
