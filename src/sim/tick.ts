import { ageYears, dayOf, DAYS_PER_SEASON, seasonOf } from './calendar';
import { ADULT_AGE } from './jobs';
import { EVENTS } from '../content/events';
import { REVOLT } from '../content/balance';
import { economyTick } from './economy';
import { endChronicle, seasonalChronicle } from './chronicle';
import { checkRank } from './rank';
import { dailyMarket } from './market';
import { dailySettlers } from './settlers';
import { syncGate } from './trail';
import { dailyHarvestFeast } from './festivals';
import { dailyFaubourg } from './faubourg';
import { dailyHealer } from './healer';
import { seasonalDomain } from './domain';
import { dailyCaravans } from './caravans';
import { dailyWar, seasonalWar } from './war';
import { dailyArmy } from './army';
import { dailyBourg, seasonalBourg } from './bourg';
import { revoltDays, seasonalLegacy, seasonalRents } from './legacy';
import { seasonalRoad } from './road';
import { dailyDiplomacy, seasonalDiplomacy } from './diplomacy';
import { tutorialStep } from './tutorial';
import { dailyEvents, trigger } from './events';
import { occupancy } from './grid';
import { assignHomes } from './housing';
import { assignWorkers } from './jobs';
import { byRole } from './people';
import { averageHappiness, dailyPopulation, seasonalPopulation } from './population';
import { successionCandidates } from './succession';
import { createRng } from './rng';
import type { GameState } from './types';
import { drawWeather } from './weather';
import { seasonalVoices } from './voices';
import { seasonalHanse } from './hanse';
import { seasonalCourt } from './court';

/** The chief's death and the people's anger: events the game must open. */
function dailyStory(s: GameState): void {
  if (s.flags.chiefDied) {
    delete s.flags.chiefDied;
    if (successionCandidates(s).length) trigger(s, 'succession');
    else endChronicle(s);
  }
  s.lowMoodDays = averageHappiness(s) < REVOLT.below ? s.lowMoodDays + 1 : 0;
  const aldric = byRole(s, 'ambitious');
  if (s.lowMoodDays >= revoltDays(s) && aldric && ageYears(aldric.birthDay, dayOf(s.tick)) >= ADULT_AGE) {
    s.lowMoodDays = 0;
    trigger(s, 'revolt');
  }
}

/** Advance the simulation by one tick (1 s of real time at x1). */
export function step(s: GameState): { newDay: boolean; newSeason: boolean } {
  if (s.ended) return { newDay: false, newSeason: false };
  const rng = createRng(s.rng);
  const prevDay = dayOf(s.tick);
  const { hungry, cold } = s.today;
  economyTick(s);
  tutorialStep(s);
  if (!hungry && s.today.hungry) s.alerts.push({ key: 'alert.hunger', day: prevDay });
  if (!cold && s.today.cold) s.alerts.push({ key: 'alert.cold', day: prevDay });
  s.tick++;
  const day = dayOf(s.tick);
  const newDay = day !== prevDay;
  const newSeason = newDay && day % DAYS_PER_SEASON === 0;
  if (newDay) {
    dailyPopulation(s, rng);
    seasonalChronicle(s);
    if (!s.villagers.length) endChronicle(s);
    if (newSeason) {
      s.weather = drawWeather(seasonOf(day), rng);
      s.alerts.push({ key: `alert.weather.${s.weather}`, day });
      seasonalPopulation(s, rng);
      seasonalDiplomacy(s, rng);
      seasonalBourg(s);
      seasonalLegacy(s);
      seasonalCourt(s);
      seasonalRents(s);
      seasonalRoad(s);
      seasonalDomain(s, rng);
      seasonalWar(s);
      seasonalVoices(s, rng);
      seasonalHanse(s, rng);
    }
    dailyStory(s);
    dailyHealer(s);
    dailyDiplomacy(s);
    dailyMarket(s);
    dailySettlers(s);
    syncGate(s);
    dailyHarvestFeast(s);
    dailyFaubourg(s, rng);
    dailyCaravans(s, rng);
    dailyWar(s);
    dailyArmy(s);
    dailyBourg(s);
    checkRank(s);
    dailyEvents(s, rng, EVENTS);
    assignHomes(s);
    assignWorkers(s, occupancy(s));
    if (s.today.hungry) s.stats.hungryDays++;
    if (s.villagers.length) s.stats.minMood = Math.min(s.stats.minMood, averageHappiness(s));
    s.today = { hungry: false, cold: false };
    s.recentDeaths = s.recentDeaths.filter((d) => d > day - DAYS_PER_SEASON);
    s.alerts = s.alerts.filter((a) => a.day >= day - 1);
  }
  s.rng = rng.state();
  return { newDay, newSeason };
}
