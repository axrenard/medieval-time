// The council's vote (M4), asked before a great decision: it passes, or the chief may override it at a price.
import { t } from '../i18n/t';
import { overrideVote, voiceOf, votePasses, votesOn, voteThreshold, type VoteKind } from '../sim/voices';
import type { UiContext } from './context';

/** True when the decision may go ahead: no vote, a vote won, or one overridden (after the chief agreed to its cost). */
export async function councilAllows(ctx: UiContext, kind: VoteKind): Promise<boolean> {
  const s = ctx.getState();
  if (!votesOn(s, kind)) return true;
  if (votePasses(s)) { ctx.toast(t('vote.yes')); return true; }
  const ok = await ctx.confirm(t('vote.no', { voice: Math.round(voiceOf(s, 'guilds')), n: voteThreshold(s) }), t('vote.override'), true);
  if (!ok) return false;
  overrideVote(ctx.getState());
  ctx.onStateChanged();
  return true;
}
