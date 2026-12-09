import { describe, expect, it } from 'vitest';
import { fr } from '../src/i18n/fr';
import { BUILD_GROUPS, BUILDINGS } from '../src/content/buildings';
import { EVENTS } from '../src/content/events';
import { FESTIVALS } from '../src/content/festivals';
import { TRAITS } from '../src/content/traits';
import { ACH_CATS, ACHIEVEMENTS } from '../src/sim/achievements';
import { TAX_RATES } from '../src/sim/bourg';
import { JOBS } from '../src/sim/jobs';
import { TOWN_KINDS } from '../src/sim/kingdom';
import { LAYERS } from '../src/sim/layers';
import { LEGACY_FLAGS } from '../src/sim/legacy';
import { TUTORIAL } from '../src/sim/tutorial';
import { RANKS, RESOURCES } from '../src/sim/types';
import { VOICES } from '../src/sim/voices';
import { WEATHER_EFFECTS } from '../src/sim/weather';
import { CHAPTERS } from '../src/ui/guide';
import { JOB_GROUPS } from '../src/ui/jobsPanel';

/** t() falls back to the raw key: a missing text shows as `building.x.name` on screen. */
const missing = (keys: string[]) => keys.filter((k) => fr[k] === undefined);
const each = <T>(xs: readonly T[], ...forms: ((x: T) => string)[]) => xs.flatMap((x) => forms.map((f) => f(x)));

describe('dynamic text keys', () => {
  const families: Record<string, string[]> = {
    res: each(RESOURCES, (r) => `res.${r}`),
    building: each(Object.keys(BUILDINGS), (b) => `building.${b}.name`, (b) => `building.${b}.desc`),
    buildGroup: each(Object.keys(BUILD_GROUPS), (g) => `build.group.${g}`),
    job: [...each(JOBS, (j) => `job.${j}`, (j) => `job.one.${j}`), 'job.one.idle'],
    jobGroup: each(Object.keys(JOB_GROUPS), (g) => `jobs.group.${g}`),
    season: each([0, 1, 2, 3], (n) => `season.${n}`),
    weather: each(Object.keys(WEATHER_EFFECTS), (w) => `weather.${w}`),
    mood: each([0, 1, 2, 3, 4], (n) => `mood.${n}`),
    speed: each([0, 1, 2, 3], (n) => `ui.speed.${n}`),
    short: each(['build', 'villagers', 'diplomacy', 'village', 'menu', 'kingdom'], (id) => `ui.short.${id}`),
    place: each(RANKS.filter((r) => r !== 'hamlet'), (r) => `ui.place.${r}`),
    ach: [...each(ACHIEVEMENTS, (a) => `ach.${a.id}.title`, (a) => `ach.${a.id}.desc`), ...each(ACH_CATS, (c) => `ach.cat.${c}`)],
    tutorial: each(TUTORIAL, (s) => `tutorial.${s.id}.title`, (s) => `tutorial.${s.id}.hint`),
    event: EVENTS.flatMap((e) => [`event.${e.id}.title`, `event.${e.id}.text`, ...e.choices.map((c) => `event.${e.id}.choice.${c.id}`)]),
    // a regency has its own choice text
    succession: each(['heir', 'notable', 'adult'], (k) => `event.succession.kind.${k}`),
    festival: each(FESTIVALS, (f) => `fest.${f.id}.desc`),
    trait: each(TRAITS, (x) => `trait.${x}`),
    layer: each(LAYERS, (l) => `layer.${l}`),
    temper: each(['greedy', 'pious', 'warlike', 'friendly', 'fair'], (x) => `temper.${x}`),
    relation: each(['scorn', 'displeased', 'neutral', 'kind', 'protects'], (x) => `relation.${x}`),
    town: [...each(TOWN_KINDS, (k) => `town.kind.${k}`, (k) => `town.desc.${k}`), ...each(['free', 'tribute', 'dominated'], (x) => `town.status.${x}`)],
    war: [...each(['tribute', 'dominated'], (x) => `war.status.${x}`), ...each([1, 2], (n) => `war.resent.${n}`)],
    tax: each(TAX_RATES, (r) => `tax.${r}`),
    voice: each(VOICES, (v) => `voice.${v}`, (v) => `voice.${v}.high`, (v) => `voice.${v}.low`),
    legacy: each(LEGACY_FLAGS, (l) => `legacy.${l}`),
    domain: [...each(['low', 'normal', 'high'], (x) => `domain.tax.${x}`), ...each(['mill', 'chapel', 'palisade'], (w) => `domain.work.${w}`), ...each(['food', 'beer', 'gold'], (k) => `domain.gift.${k}`)],
    land: each(['path', 'erase'], (m) => `land.${m}.name`, (m) => `land.${m}.desc`, (m) => `land.${m}.go`, (m) => `land.${m}.start`, (m) => `land.${m}.next`),
    guide: each(CHAPTERS, (c) => `guide.${c}.title`, (c) => `guide.${c}.text`),
    caravan: [...each(['road', 'river'], (r) => `caravan.route.${r}`), ...each(['sell', 'buy'], (k) => `caravan.${k}.short`, (k) => `caravan.less.${k}`, (k) => `caravan.more.${k}`)],
    hanse: each(['island', 'foreign'], (w) => `kingdom.hanse.${w}`),
    goal: [...each(['pop', 'wall', 'church', 'guilds', 'council'], (g) => `goal.${g}`), ...each(['arsenal', 'towns', 'capital'], (g) => `crown.${g}`)],
    found: each(['f', 'm'], (v) => `found.sex.${v}`),
  };
  for (const [name, keys] of Object.entries(families)) it(`${name}: every key has a text`, () => expect(missing(keys)).toEqual([]));
});

describe('literal text keys', () => {
  const sources = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true });
  it("every t('…') in src has a text", () => {
    const keys = new Set<string>();
    // t('key' or t("key", not part of another name (set('…'), get('…'))
    for (const code of Object.values(sources)) for (const m of code.matchAll(/(?<![\w.$])t\(\s*['"]([\w.-]+)['"]/g)) keys.add(m[1]);
    expect(keys.size).toBeGreaterThan(100);
    expect(missing([...keys])).toEqual([]);
  });
});
