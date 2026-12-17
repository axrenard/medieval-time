// The court's server (public/api/cour.php, same site): the outbox goes first, then a sync brings the court and our effects.
import { applyEffects, joinCourt, kingProfile, refused, type CourtEffect, type CourtView } from '../sim/court';
import type { GameState } from '../sim/types';
import { courtParams } from '../ui/courtText';

const URL_API = 'api/cour.php';

export type Reply = { ok: true; [k: string]: unknown } | { ok: false; error: string };

/** One call; a network failure (offline, server down) is `null`, not a refusal. */
export async function call(body: Record<string, unknown>): Promise<Reply | null> {
  try {
    const r = await fetch(URL_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    const o = await r.json().catch(() => null);
    return o && typeof o === 'object' && typeof (o as Reply).ok === 'boolean' ? (o as Reply) : null;
  } catch { return null; }
}

/** Founds a court (create) or joins a friend's (join, with their code): the game is linked to it. */
export async function enterCourt(s: GameState, code?: string): Promise<{ ok: boolean; error?: string }> {
  const r = await call(code ? { action: 'join', court: code.trim().toUpperCase(), king: kingProfile(s) } : { action: 'create', king: kingProfile(s) });
  if (!r) return { ok: false, error: 'network' };
  if (!r.ok) return { ok: false, error: r.error };
  joinCourt(s, String(r.court), String(r.pid), String(r.token));
  if (r.state) s.court!.view = r.state as CourtView;
  return { ok: true };
}

let running: Promise<SyncResult> | null = null;
export interface SyncResult { online: boolean; applied: number; refusals: string[] }

/** Sends what waits, then brings back the court; one at a time (a second call waits for the first). */
export function syncCourt(s: GameState): Promise<SyncResult> {
  running ??= doSync(s).finally(() => { running = null; });
  return running;
}

async function doSync(s: GameState): Promise<SyncResult> {
  const link = s.court;
  const out: SyncResult = { online: false, applied: 0, refusals: [] };
  if (!link) return out;
  const auth = { court: link.code, pid: link.pid, token: link.token };
  while (link.outbox.length) {
    const a = link.outbox[0];
    const r = await call({ ...a.body, ...auth, aid: a.aid });
    if (!r) return out; // offline: kept for the next time
    link.outbox.shift();
    if (!r.ok) { refused(s, a); out.refusals.push(r.error); }
  }
  const ack = [...link.ack];
  const r = await call({ action: 'sync', ...auth, king: kingProfile(s), ack });
  if (!r) return out;
  out.online = true;
  if (!r.ok) { out.refusals.push(r.error); return out; }
  link.ack = link.ack.filter((id) => !ack.includes(id));
  const view = r.state as CourtView;
  link.view = view;
  // the news are put into words now (the chronicle keeps them as they were said)
  const effects = ((view.effects ?? []) as CourtEffect[]).map((e) => (e.kind === 'line' ? { ...e, params: courtParams(view, (e.params ?? {}) as Record<string, unknown>) } : e));
  out.applied = applyEffects(s, effects);
  // the effects that answered (a debt paid) leave right away
  if (link.outbox.length) await doSyncOutbox(s);
  return out;
}

async function doSyncOutbox(s: GameState): Promise<void> {
  const link = s.court;
  if (!link) return;
  while (link.outbox.length) {
    const a = link.outbox[0];
    const r = await call({ ...a.body, court: link.code, pid: link.pid, token: link.token, aid: a.aid });
    if (!r) return;
    link.outbox.shift();
    if (!r.ok) refused(s, a);
  }
}
