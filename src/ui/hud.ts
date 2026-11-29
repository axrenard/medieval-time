import { t } from '../i18n/t';
import type { Speed } from '../game/clock';
import { dayInSeason, dayOf, seasonOf, yearOf } from '../sim/calendar';
import { storageCapacity } from '../sim/economy';
import { housingCapacity } from '../sim/housing';
import { averageHappiness } from '../sim/population';
import type { GameState, Resource, Weather } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';

export const RES_ICONS: Record<Resource, string> = { wood: '🪵', stone: '🪨', food: '🌾', gold: '🪙' };
const WEATHER_ICONS: Record<Weather, string> = { normal: '⛅', rain: '🌧️', drought: '☀️', good: '🌤️', snow: '❄️', bitter: '🥶', mild: '🌨️' };
const SPEED_ICONS = ['⏸', '▶', '⏩', '⏭'];

export const moodWord = (happiness: number) => t(`mood.${Math.max(0, Math.min(4, Math.floor(happiness / 20)))}`);

export function mountHud(root: HTMLElement, ctx: UiContext) {
  const chip = (ico: string, label: string) => {
    const value = h('span', { class: 'val' });
    const el = h('span', { class: 'chip', title: label }, h('span', { class: 'ico', 'aria-hidden': 'true' }, ico), value);
    return { el, value };
  };
  const resources = Object.keys(RES_ICONS) as Resource[];
  const res = Object.fromEntries(resources.map((r) => [r, chip(RES_ICONS[r], t(`res.${r}`))])) as Record<Resource, ReturnType<typeof chip>>;
  const pop = chip('👥', t('res.population'));
  const mood = chip('🙂', t('res.happiness'));
  const place = h('span', { class: 'place' });
  const date = h('span', { class: 'date' });
  const weather = h('span', { class: 'chip', role: 'img' });
  const speedBtns = SPEED_ICONS.map((ico, i) =>
    h('button', { 'aria-label': t(`ui.speed.${i}`), title: t(`ui.speed.${i}`), onclick: () => ctx.setSpeed(i as Speed) }, ico));
  const bar = h('div', { class: 'hud frame' },
    h('div', { class: 'res' }, ...resources.map((r) => res[r].el), pop.el, mood.el),
    h('div', { class: 'time' }, place, date, weather, h('div', { class: 'speed', role: 'group' }, ...speedBtns)));
  root.append(bar);
  // the bar's real height (it wraps on phones): panels, messages and banner are placed below it
  const publish = () => root.style.setProperty('--hud-bottom', `${Math.ceil(bar.getBoundingClientRect().bottom)}px`);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(publish).observe(bar);
  publish();

  return {
    update(s: GameState) {
      const cap = storageCapacity(s);
      for (const r of resources) {
        setText(res[r].value, String(Math.floor(s.res[r])));
        res[r].el.classList.toggle('low', r !== 'gold' && s.res[r] < 10);
        if (r !== 'gold') res[r].el.title = `${t(`res.${r}`)} — ${t('ui.storage', { n: cap })}`;
      }
      const housing = housingCapacity(s);
      setText(pop.value, `${s.villagers.length}/${housing}`);
      pop.el.title = t('ui.population', { n: s.villagers.length, cap: housing });
      const avg = averageHappiness(s);
      setText(mood.value, moodWord(avg));
      mood.el.classList.toggle('low', avg < 30);
      mood.el.title = t('ui.happiness', { mood: moodWord(avg) });
      setText(place, t(s.rank === 'village' ? 'ui.place.village' : 'ui.place', { name: s.hamletName }));
      const day = dayOf(s.tick);
      setText(date, t('date.full', { season: t(`season.${seasonOf(day)}`), year: yearOf(day), day: dayInSeason(day) }));
      setText(weather, WEATHER_ICONS[s.weather]);
      weather.title = t(`weather.${s.weather}`);
      weather.setAttribute('aria-label', t(`weather.${s.weather}`));
      // time is stopped while an event waits for a choice (or after the end): show it at once
      const sp = s.events.pending || s.ended ? 0 : ctx.getSpeed();
      speedBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === sp)));
    },
  };
}
