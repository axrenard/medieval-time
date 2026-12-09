// The three voices of the bourg (Axel, 02/12, M4): the Church, the trades, the commons. The arbitrations of the events move them;
// from the rank of bourg, a voice high brings a favour, a voice low a grievance. Once Josse has the council vote, the great decisions
// (a campaign, the heavy tax, a costly building) go to the vote: it passes if the trades are pleased; the chief can override it, at a price.
import { buffActive } from './buffs';
import { hasCouncil } from './bourg';
import { dayOf } from './calendar';
import { workforce } from './jobs';
import { isFace } from './people';
import { departVillager } from './population';
import type { Rng } from './rng';
import { atLeast, type GameState } from './types';

export type Voice = 'church' | 'guilds' | 'commons';
export const VOICES: Voice[] = ['church', 'guilds', 'commons'];
export const VOICE = {
  start: 50, high: 70, low: 30, drift: 2,
  /** a pious town: each mass or procession cheers everyone this much more; the trades pleased: workshops +5 %; the commons: newcomers x1.2 */
  festival: 3, workshops: 0.05, newcomers: 1.2,
  /** the Church displeased: a gloom; the trades: a strike of a season; the commons: a family leaves each season */
  gloom: -2, strikeDays: 8, leaving: 2,
  /** the vote passes with the trades at this much (less with a mayor); overriding it costs the trades and everyone's mood */
  vote: { usual: 50, josse: 40, chief: 35 }, override: { guilds: -20, mood: -3 },
};

export const voiceOf = (s: GameState, v: Voice) => s.voices?.[v] ?? VOICE.start;
export function addVoice(s: GameState, v: Voice, n: number): void {
  const all = (s.voices ??= { church: VOICE.start, guilds: VOICE.start, commons: VOICE.start });
  all[v] = Math.max(0, Math.min(100, all[v] + n));
}
/** The voices weigh from the rank of bourg on (a hamlet's are only remembered). */
const heard = (s: GameState) => atLeast(s.rank, 'bourg');
export const voiceHigh = (s: GameState, v: Voice) => heard(s) && voiceOf(s, v) >= VOICE.high;
export const voiceLow = (s: GameState, v: Voice) => heard(s) && voiceOf(s, v) <= VOICE.low;

/** Each season: the grievances of a voice too low, then every voice drifts back towards the middle. */
export function seasonalVoices(s: GameState, rng: Rng): void {
  const d = dayOf(s.tick);
  if (voiceLow(s, 'guilds') && !buffActive(s, 'strike')) {
    s.buffs = s.buffs.filter((b) => b.until > d); // drop the buffs gone by
    s.buffs.push({ id: 'strike', until: d + VOICE.strikeDays });
    s.alerts.push({ key: 'alert.strike', day: d });
  }
  if (voiceLow(s, 'commons')) {
    const pool = workforce(s).filter((v) => !isFace(v) && v.role === null);
    for (let k = 0; k < VOICE.leaving && pool.length; k++) departVillager(s, pool.splice(Math.floor(rng.next() * pool.length), 1)[0], 'alert.commonsLeave');
  }
  if (!s.voices) return;
  for (const v of VOICES) s.voices[v] += Math.sign(VOICE.start - s.voices[v]) * Math.min(VOICE.drift, Math.abs(VOICE.start - s.voices[v]));
}

// ---- the council's vote
export type VoteKind = 'campaign' | 'tax' | 'building';
/** The cost from which a building goes to the vote. */
export const VOTED_BUILDING = 150;
export const votesOn = (s: GameState, kind: VoteKind) => hasCouncil(s) && (!!s.flags.council_votes || (kind === 'tax' && !!s.flags.council_tax_vote));
export const voteThreshold = (s: GameState) => (s.flags.mayor_chief ? VOICE.vote.chief : s.flags.mayor_josse ? VOICE.vote.josse : VOICE.vote.usual);
export const votePasses = (s: GameState) => voiceOf(s, 'guilds') >= voteThreshold(s);
/** The chief goes against the council's vote. */
export function overrideVote(s: GameState): void {
  addVoice(s, 'guilds', VOICE.override.guilds);
  for (const v of s.villagers) v.happiness = Math.max(0, Math.min(100, v.happiness + VOICE.override.mood));
}
/** The mayor's election: won if the trades and the commons are pleased on the whole. */
export const electionWon = (s: GameState) => (voiceOf(s, 'guilds') + voiceOf(s, 'commons')) / 2 >= VOICE.start;
