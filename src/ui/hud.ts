import { t } from '../i18n/t';
import type { Speed } from '../game/clock';
import { dayInSeason, dayOf, seasonOf, yearOf } from '../sim/calendar';
import { dailyBalance, storageCapacity } from '../sim/economy';
import { housingCapacity } from '../sim/housing';
import { averageHappiness } from '../sim/population';
import { atLeast, BOURG_GOODS, CITY_GOODS, GOODS, MAIN_RESOURCES as RESOURCES, type GameState, type Resource } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';
import { num, signed } from './format';
import { icon, RES_ICON, WEATHER_ICON, type IconName } from './icons';

const SPEED_ICONS: IconName[] = ['pause', 'play', 'fast', 'faster'];

export const moodWord = (happiness: number) => t(`mood.${Math.max(0, Math.min(4, Math.floor(happiness / 20)))}`);
const moodIcon = (happiness: number): IconName => (happiness < 40 ? 'sad' : happiness < 60 ? 'calm' : 'happy');

/** Replaces a chip's icon only when it changes (weather, mood). */
function swapIcon(holder: HTMLElement, name: IconName) {
  if (holder.dataset.icon === name) return;
  holder.dataset.icon = name;
  holder.replaceChildren(icon(name));
}

export function mountHud(root: HTMLElement, ctx: UiContext, openFigures: () => void) {
  const chip = (name: IconName, label: string) => {
    const ico = h('span', { class: 'ico-holder' });
    swapIcon(ico, name);
    const value = h('span', { class: 'val' });
    const el = h('span', { class: 'chip', title: label }, ico, value);
    return { el, value, ico };
  };
  // every resource has its chip: the goods on a second line, from the rank that makes them
  const ALL: Resource[] = [...RESOURCES, ...GOODS];
  const res = Object.fromEntries(ALL.map((r) => [r, chip(RES_ICON[r], t(`res.${r}`))])) as Record<Resource, ReturnType<typeof chip>>;
  // gained or lost per day, so a lean season shows before the stores run out (phones: food only)
  const FLOWS = ALL.filter((r) => r !== 'gold');
  const rates = Object.fromEntries(FLOWS.map((r) => [r, h('span', { class: r === 'food' ? 'rate' : 'rate minor', 'data-rate': r })])) as Record<Resource, HTMLElement>;
  for (const r of FLOWS) res[r].el.append(rates[r]);
  const pop = chip('population', t('res.population'));
  const mood = chip('happy', t('res.happiness'));
  mood.el.classList.add('mood');
  const place = h('span', { class: 'place' });
  const date = h('span', { class: 'date' });
  // a phone held sideways: a short date, so the date and the speeds keep to the resources' line (Axel, 03/12)
  const dateShort = h('span', { class: 'date-short' });
  const weather = h('span', { class: 'chip weather', role: 'img' });
  const speedBtns = SPEED_ICONS.map((name, i) =>
    h('button', { 'aria-label': t(`ui.speed.${i}`), title: t(`ui.speed.${i}`), onclick: () => ctx.setSpeed(i as Speed) }, icon(name)));
  // the goods on a second line, the town's luxuries on a third
  // touching the resources opens the figures: their names, stocks and flows (a phone has no hover, 02/12)
  const opens = { role: 'button', tabindex: '0', 'aria-label': t('ui.hud.figures'), onclick: () => openFigures(), onkeydown: (e: Event) => { if ((e as KeyboardEvent).key === 'Enter') openFigures(); } };
  const goodsRow = h('div', { class: 'res goods', hidden: true, ...opens }, ...GOODS.filter((r) => !CITY_GOODS.includes(r)).map((r) => res[r].el));
  const luxuryRow = h('div', { class: 'res goods luxury', hidden: true, ...opens }, ...CITY_GOODS.map((r) => res[r].el));
  const bar = h('div', { class: 'hud frame' },
    h('div', { class: 'res main', ...opens }, ...RESOURCES.map((r) => res[r].el), pop.el, mood.el),
    h('div', { class: 'time' }, place, date, dateShort, weather, h('div', { class: 'speed', role: 'group' }, ...speedBtns)),
    goodsRow, luxuryRow);
  root.append(bar);
  // the bar's real height (it wraps on phones): panels, messages and banner are placed below it
  const publish = () => root.style.setProperty('--hud-bottom', `${Math.ceil(bar.getBoundingClientRect().bottom)}px`);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(publish).observe(bar);
  publish();

  let flowKey = '';
  return {
    update(s: GameState) {
      const cap = storageCapacity(s);
      goodsRow.hidden = s.rank === 'hamlet';
      for (const r of BOURG_GOODS) res[r].el.hidden = !atLeast(s.rank, 'bourg');
      luxuryRow.hidden = !atLeast(s.rank, 'city');
      for (const r of ALL) {
        setText(res[r].value, String(Math.floor(s.res[r])));
        res[r].el.classList.toggle('low', RESOURCES.includes(r) && (r === 'tools' ? s.res.tools < 2 : r !== 'gold' && s.res[r] < 10));
      }
      // the flows and their titles: worked out again only when the day or what they hang on changes (not 10 times a second);
      // shortcut: productivity drifting within a day (mood, health) shows the next day
      const key = [Math.floor(dayOf(s.tick)), s.weather, s.rank, cap, s.buildings.filter((b) => b.built && !b.ruined).length, s.villagers.map((v) => `${v.job}${v.work}${v.sick ? '!' : ''}${v.happiness < 30 ? '-' : ''}`).join(),
        s.buffs.map((b) => b.id + b.until).join(), JSON.stringify(s.flags), JSON.stringify(s.voices ?? null)].join('|');
      if (key !== flowKey) {
        flowKey = key;
        const { made, used } = dailyBalance(s);
        for (const r of FLOWS) {
          const net = made[r] - used[r];
          setText(rates[r], `${signed(net)}/j`);
          rates[r].classList.toggle('down', net < -0.05);
          res[r].el.title = `${r === 'tools' ? t('ui.tools') : `${t(`res.${r}`)} — ${t('ui.storage', { n: cap })}`}\n${t('ui.rate', { made: num(made[r]), used: num(used[r]) })}${r === 'food' ? `\n${t('ui.foodRate')}` : ''}`;
        }
      }
      const housing = housingCapacity(s);
      setText(pop.value, `${s.villagers.length}/${housing}`);
      pop.el.title = `${t('ui.population', { n: s.villagers.length, cap: housing })}\n${t('ui.grow')}`;
      const avg = averageHappiness(s);
      setText(mood.value, moodWord(avg));
      swapIcon(mood.ico, moodIcon(avg));
      mood.el.classList.toggle('low', avg < 30);
      mood.el.title = t('ui.happiness', { mood: moodWord(avg) });
      setText(place, t(s.rank === 'hamlet' ? 'ui.place' : `ui.place.${s.rank}`, { name: s.hamletName }));
      const day = dayOf(s.tick);
      setText(date, t('date.full', { season: t(`season.${seasonOf(day)}`), year: yearOf(day), day: dayInSeason(day) }));
      setText(dateShort, t('date.short', { season: t(`season.${seasonOf(day)}`), year: yearOf(day), day: dayInSeason(day) }));
      swapIcon(weather, WEATHER_ICON[s.weather]);
      weather.title = t(`weather.${s.weather}`);
      weather.setAttribute('aria-label', t(`weather.${s.weather}`));
      // time is stopped while an event waits for a choice (or after the end): show it at once
      const sp = s.events.pending || s.ended ? 0 : ctx.getSpeed();
      speedBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === sp)));
    },
  };
}
