import { dayOf, DAYS_PER_SEASON, seasonOf } from './calendar';
import { EVENTS } from '../content/events';
import { economyTick } from './economy';
import { dailyEvents } from './events';
import { occupancy } from './grid';
import { assignHomes } from './housing';
import { assignWorkers } from './jobs';
import { dailyPopulation, seasonalPopulation } from './population';
import { createRng } from './rng';
import type { GameState } from './types';
import { drawWeather } from './weather';

/** Advance the simulation by one tick (1 s of real time at x1). */
export function step(s: GameState): { newDay: boolean; newSeason: boolean } {
  const rng = createRng(s.rng);
  const prevDay = dayOf(s.tick);
  const { hungry, cold } = s.today;
  economyTick(s);
  if (!hungry && s.today.hungry) s.alerts.push({ key: 'alert.hunger', day: prevDay });
  if (!cold && s.today.cold) s.alerts.push({ key: 'alert.cold', day: prevDay });
  s.tick++;
  const day = dayOf(s.tick);
  const newDay = day !== prevDay;
  const newSeason = newDay && day % DAYS_PER_SEASON === 0;
  if (newDay) {
    dailyPopulation(s, rng);
    if (newSeason) {
      s.weather = drawWeather(seasonOf(day), rng);
      s.alerts.push({ key: `alert.weather.${s.weather}`, day });
      seasonalPopulation(s, rng);
    }
    dailyEvents(s, rng, EVENTS);
    assignHomes(s);
    assignWorkers(s, occupancy(s));
    s.today = { hungry: false, cold: false };
    s.recentDeaths = s.recentDeaths.filter((d) => d > day - DAYS_PER_SEASON);
    s.alerts = s.alerts.filter((a) => a.day >= day - 1);
  }
  s.rng = rng.state();
  return { newDay, newSeason };
}
