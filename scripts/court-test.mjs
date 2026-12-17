// End-to-end test of the court server (public/api/cour.php): starts `php -S`, plays four kings through every action.
// Usage (in site/): node scripts/court-test.mjs   — needs `php` on PATH. Sessions last MT_COURT_WEEK seconds (3 here).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8790, URL_ = `http://127.0.0.1:${PORT}/api/cour.php`, WEEK = Number(process.env.COURT_TEST_WEEK ?? 3);
const data = mkdtempSync(join(tmpdir(), 'court-'));
const php = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', 'public'], { env: { ...process.env, MT_COURT_DATA: data, MT_COURT_WEEK: String(WEEK) }, stdio: ['ignore', 'ignore', process.env.COURT_TEST_DEBUG ? 'inherit' : 'ignore'] });
const ok = (m) => console.log('OK', m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function raw(body, method = 'POST') {
  const r = await fetch(URL_, { method, headers: { 'Content-Type': 'application/json' }, body: method === 'POST' ? body : undefined });
  assert.match(r.headers.get('content-type') ?? '', /application\/json/);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  return { status: r.status, json: await r.json() };
}
const post = async (body) => (await raw(JSON.stringify(body))).json;
async function must(body) { const j = await post(body); assert.equal(j.ok, true, `${body.action}: ${JSON.stringify(j)}`); return j; }
async function refused(body, error, status) {
  const r = await raw(JSON.stringify(body));
  assert.equal(r.json.ok, false, `${body.action} should fail`);
  assert.equal(r.json.error, error, `${body.action}: ${JSON.stringify(r.json)}`);
  if (status) assert.equal(r.status, status);
}

const profile = (name, o = {}) => ({ house: `Maison ${name}`, name, sex: 'm', realm: `Terre ${name}`, rank: 'kingdom', arms: { field: 'plain', tinctures: ['or', 'azur'] }, pop: 120, soldiers: 50, gold: 1000, food: 500, ...o });
const K = {};
const id = (k) => ({ court: K.code, pid: k.pid, token: k.token });
const act = (k, action, o = {}) => must({ action, ...id(k), ...o });
const sync = async (k) => (await act(k, 'sync', { king: k.profile, ack: [] })).state;
const fx = (st, kind) => st.effects.filter((e) => e.kind === kind);
async function ackAll(k) { const st = await sync(k); await act(k, 'sync', { ack: st.effects.map((e) => e.id) }); }
async function nextWeek() {
  const w = (await sync(K.A)).week;
  for (;;) { await sleep(100); const st = await sync(K.A); if (st.week > w) return st.week; }
}
const prop = async (k, kind, target = null, params = {}) => (await act(k, 'propose', { kind, target, params })).proposal;
const vote = (k, proposal, yes) => act(k, 'vote', { proposal, yes });
const result = (st, pid) => st.results.filter((r) => r.id === pid).at(-1);
const orders = (o = {}) => ({ commerce: 'free', works: 'free', war: 'free', aid: 'free', dynasty: 'free', follow: null, maxSoldiers: 5, maxGold: 100, ...o });

try {
  for (let i = 0; i < 50; i++) { try { await fetch(URL_); break; } catch { await sleep(100); } }

  // ---- boundary
  assert.equal((await raw('', 'GET')).status, 405); ok('GET refused (405)');
  let r = await raw('x'.repeat(70000)); assert.equal(r.json.error, 'too_big'); assert.equal(r.status, 400); ok('body over 64 KB refused');
  assert.equal((await raw('[1,2]')).json.error, 'bad_json'); ok('non-object JSON refused');
  await refused({ action: 'nope' }, 'bad_action');
  await refused({ action: 'sync', court: '../etc' }, 'bad_court');
  await refused({ action: 'join', court: 'ABCDEF', king: profile('X') }, 'no_court', 404);
  await refused({ action: 'create', king: profile('X', { arms: { motto: 'x'.repeat(1100) } }) }, 'bad_arms');
  await refused({ action: 'create', king: profile('X', { rank: 'empire' }) }, 'bad_rank');
  ok('invalid actions, codes and profiles refused');

  // ---- create and join (5 kings; E stays a hamlet)
  const c = await must({ action: 'create', king: profile('Aymeric') });
  K.code = c.court; assert.match(K.code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  K.A = { ...c, profile: profile('Aymeric') };
  for (const [n, o] of [['B', { name: 'Bérenger' }], ['C', { name: 'Clotilde', sex: 'f' }], ['D', { name: 'Dagobert', food: 10 }], ['E', { name: 'Eudes', rank: 'hamlet' }]]) {
    const p = profile(o.name, o);
    const j = await must({ action: 'join', court: K.code, king: p });
    assert.match(j.pid, /^[0-9a-f]{8}$/); assert.match(j.token, /^[0-9a-f]{32}$/);
    K[n] = { ...j, profile: p };
  }
  let st = await sync(K.A);
  assert.equal(st.kings.length, 5); assert.equal(st.rules.maxKings, 8); assert.equal(st.rules.crusade.lootPerSoldier, 40);
  ok('create + 4 joins, state and rules');
  await refused({ action: 'sync', court: K.code, pid: K.A.pid, token: '0'.repeat(32), ack: [] }, 'auth', 403); ok('bad token refused (403)');
  await refused({ action: 'send', ...id(K.E), to: K.A.pid, kind: 'letter', text: 'salut' }, 'rank', 403);
  await refused({ action: 'propose', ...id(K.E), kind: 'tolls' }, 'rank', 403);
  await refused({ action: 'league', ...id(K.E), op: 'create', name: 'X' }, 'rank', 403);
  ok('rank gating (hamlet cannot write, nor found a league)');

  // ---- phase 1: letters, ambassadors, proposals
  await nextWeek();
  const { A, B, C, D } = K;
  await act(A, 'ambassador', { who: { name: 'Gautier', role: 'captain', sex: 'm', traits: [] }, orders: orders() });
  await act(B, 'ambassador', { who: { name: 'Ermengarde', role: 'elder', sex: 'f', traits: [] }, orders: orders() });
  await act(C, 'ambassador', { who: { name: 'Bernard', role: 'merchant', sex: 'm', traits: [] }, orders: orders() });
  await act(D, 'ambassador', { who: { name: 'Garin', role: 'rogue', sex: 'm', traits: [] }, orders: orders({ maxGold: 10 }) });
  await refused({ action: 'ambassador', ...id(A), who: { name: 'X', role: 'king' }, orders: orders() }, 'bad_role');

  const letter = await act(A, 'send', { to: B.pid, kind: 'letter', text: 'Salut\u0007 cousin\n' });
  await act(A, 'send', { to: B.pid, kind: 'gift', goods: { wood: 100 }, gold: 0 });
  await act(C, 'send', { to: B.pid, kind: 'gift', goods: { stone: 100 } }); // merchant envoy: no toll
  const loan = await act(A, 'send', { to: B.pid, kind: 'loan', gold: 100, terms: { weeks: 1, rate: 10 } });
  const loan2 = await act(C, 'send', { to: D.pid, kind: 'loan', gold: 50, terms: { weeks: 2, rate: 0 } });
  const contract = await act(A, 'send', { to: C.pid, kind: 'contract', terms: { good: 'wood', qty: 50, seasons: 2, price: 20 } });
  const alliance = await act(A, 'send', { to: B.pid, kind: 'alliance' });
  const pupil = await act(D, 'send', { to: A.pid, kind: 'pupil', terms: { child: { id: 77, name: 'Petit Jehan', sex: 'm', age: 9 } } });
  await act(D, 'send', { to: C.pid, kind: 'help', text: 'Famine chez nous' });
  await refused({ action: 'send', ...id(A), to: B.pid, kind: 'gift', goods: { wood: 0 } }, 'bad_int');
  await refused({ action: 'send', ...id(A), to: B.pid, kind: 'gift', goods: { gems: 5 } }, 'bad_goods');
  await refused({ action: 'send', ...id(A), to: B.pid, kind: 'gift', gold: 100001 }, 'bad_int');
  await refused({ action: 'send', ...id(A), to: A.pid, kind: 'letter', text: 'moi' }, 'self');
  await refused({ action: 'send', ...id(A), to: B.pid, kind: 'spam', text: 'x' }, 'bad_kind');
  await refused({ action: 'answer', ...id(A), mail: letter.mail, yes: true }, 'not_open');
  await act(B, 'answer', { mail: loan.mail, yes: true });
  await act(D, 'answer', { mail: loan2.mail, yes: false });
  await act(C, 'answer', { mail: contract.mail, yes: true });
  await act(B, 'answer', { mail: alliance.mail, yes: true });
  await act(A, 'answer', { mail: pupil.mail, yes: true });
  await refused({ action: 'answer', ...id(B), mail: loan.mail, yes: true }, 'not_open');

  st = await sync(B);
  assert.equal(st.mail.find((m) => m.id === letter.mail).text, 'Salut cousin');
  const bres = fx(st, 'res').map((e) => e.res);
  assert.deepEqual(bres, [{ wood: 90 }, { stone: 100 }, { gold: 100 }]);
  assert.deepEqual(st.alliances, [[A.pid, B.pid, 'defense']]);
  assert.equal(st.loans[0].owed, 110);
  ok('letters: text cleaned, gift with 10% toll, merchant without toll, loan accepted, alliance');
  st = await sync(C);
  assert.deepEqual(fx(st, 'res').map((e) => e.res), [{ gold: 50 }]); ok('refused loan: gold back to the lender');
  const ct = st.contracts[0]; assert.equal(ct.left, 2); assert.equal(ct.active, true);
  await act(A, 'deliver', { contract: ct.id });
  st = await sync(C);
  assert.deepEqual(fx(st, 'res').at(-1).res, { wood: 45 });
  const pay = fx(st, 'pay')[0]; assert.equal(pay.gold, 20); assert.equal(pay.to, A.pid);
  await act(C, 'paid', { effect: pay.id, gold: 20 });
  await refused({ action: 'paid', ...id(C), effect: pay.id, gold: 20 }, 'not_found');
  st = await sync(A);
  assert.deepEqual(fx(st, 'res').at(-1).res, { gold: 20 });
  assert.equal(fx(st, 'guest')[0].villager.name, 'Petit Jehan');
  ok('contract: delivery with toll, pay/paid, pupil hosted');
  for (const k of [A, B, C, D]) await ackAll(k);

  // proposals of this week
  const pTolls = await prop(A, 'tolls');
  const pCrusade = await prop(A, 'crusade');
  await refused({ action: 'propose', ...id(A), kind: 'coin' }, 'too_many', 403);
  const pGranary = await prop(B, 'granary');
  const pPres = await prop(B, 'president', A.pid);
  const pWork = await prop(C, 'work', null, { work: 'cathedral' });
  const pKnow = await prop(C, 'knowledge');
  await refused({ action: 'propose', ...id(D), kind: 'work', params: { work: 'pyramid' } }, 'bad_work');
  await refused({ action: 'propose', ...id(D), kind: 'concile', target: B.pid }, 'not_eligible');
  await refused({ action: 'propose', ...id(D), kind: 'bogus' }, 'bad_kind');
  for (const p of [pTolls, pCrusade, pGranary, pPres, pWork, pKnow]) { await vote(A, p, true); await vote(B, p, true); }
  await vote(D, pTolls, false); // C is absent: its merchant votes yes on commerce → 3 yes 1 no
  await vote(D, pCrusade, false);
  await vote(C, pKnow, false); await vote(D, pKnow, true);
  st = await sync(A);
  // mandates stay secret until the close (only the rogue reads them)
  assert.equal(st.proposals.find((p) => p.id === pTolls).votes[D.pid], undefined);
  assert.equal(st.proposals.find((p) => p.id === pTolls).votes[A.pid], 'yes');
  assert.equal(st.kings.find((k) => k.pid === B.pid).orders, undefined); assert.ok(st.kings.find((k) => k.pid === A.pid).orders);
  st = await sync(D);
  assert.ok(st.kings.find((k) => k.pid === B.pid).orders, 'rogue sees orders');
  ok('proposals and votes (2 per week, orders hidden but from the rogue)');

  // ---- phase 2
  await nextWeek();
  st = await sync(A);
  assert.equal(result(st, pTolls).adopted, true); assert.equal(result(st, pTolls).detail.votes[C.pid], 'yes');
  assert.ok(st.flags.tollsUntil >= st.week); assert.equal(st.flags.president, A.pid);
  assert.ok(fx(st, 'buff').some((e) => e.buff === 'court_tolls' && e.seasons === 4));
  assert.ok(fx(st, 'buff').some((e) => e.buff === 'court_knowledge'));
  assert.equal(st.granary.food, 0); assert.equal(st.works[0].kind, 'cathedral');
  assert.equal(st.proposals.find((p) => p.id === pCrusade).stage, 'gather');
  assert.equal(fx(st, 'line').find((e) => e.key === 'ward.host').params.vid, 77);
  assert.ok(st.log.some((l) => l.key.startsWith('encounter.')));
  ok('session 1: tolls by the merchant envoy, president, granary, work, knowledge, crusade gathers, encounter');
  st = await sync(D);
  assert.deepEqual(fx(st, 'child')[0].vid, 77); assert.equal(fx(st, 'child')[0].trait, 'courtly'); ok('ward back with courtly');
  assert.ok(fx(st, 'buff').some((e) => e.buff === 'court_knowledge')); // D voted yes
  for (const k of [A, B, C, D]) await ackAll(k);

  await act(A, 'engage', { proposal: pCrusade, soldiers: 40 });
  await act(B, 'engage', { proposal: pCrusade, soldiers: 10 });
  await refused({ action: 'engage', ...id(D), proposal: pCrusade, soldiers: 5 }, 'not_yes', 403);
  await act(A, 'granary', { put: 200 });
  await act(D, 'granary', { take: 100 });
  await refused({ action: 'granary', ...id(D), take: 10 }, 'already_took', 403);
  await refused({ action: 'granary', ...id(A), take: 10 }, 'not_hungry', 403);
  st = await sync(D); assert.deepEqual(fx(st, 'res').at(-1).res, { food: 100 });
  const work = st.works[0].id;
  await act(C, 'contribute', { work, goods: { stone: 400, wood: 200, gold: 300 } });
  st = await sync(C);
  assert.equal(st.works[0].done, true);
  assert.ok(fx(st, 'flag').some((e) => e.flag === 'court_cathedral' && e.on));
  assert.ok(fx(st, 'prestige').some((e) => e.n === 3));
  await act(A, 'send', { to: B.pid, kind: 'gift', goods: { wood: 100 } });
  st = await sync(B); assert.deepEqual(fx(st, 'res').at(-1).res, { wood: 100 });
  ok('crusade engaged, granary put/take, cathedral done, gifts without toll');

  const pTruce = await prop(A, 'truce');
  const pFair = await prop(A, 'fair');
  const pTourney = await prop(B, 'tourney');
  const pMarriage = await prop(B, 'marriage', C.pid);
  const pArb = await prop(C, 'arbitrate', D.pid, { gold: 50, reason: 'vol de grain' });
  const pEmb = await prop(C, 'embargo', D.pid);
  const pRelief = await prop(D, 'relief', D.pid);
  const pCoin = await prop(D, 'coin');
  for (const p of [pTruce, pFair, pTourney, pMarriage, pArb, pEmb, pRelief, pCoin]) for (const k of [A, B, C]) await vote(k, p, true);
  await vote(D, pTruce, true); await vote(B, pTruce, false); // one no: no truce
  await vote(D, pRelief, true); await vote(D, pCoin, true);
  // D does not vote on arbitrate/embargo: the rogue envoy says no for his king
  await act(C, 'ambassador', { who: { name: 'Anselme', role: 'friar', sex: 'm', traits: [] }, orders: orders() });

  // ---- phase 3
  await nextWeek();
  st = await sync(A);
  assert.equal(result(st, pTruce).adopted, false); assert.equal(st.flags.truceUntil, 0);
  assert.equal(result(st, pArb).detail.votes[D.pid], 'no');
  assert.equal(result(st, pArb).adopted, true); assert.equal(result(st, pEmb).adopted, true);
  assert.ok(st.fair && st.fair.until === st.week);
  const cr = st.results.find((x) => x.id === pCrusade && x.detail.outcome);
  assert.equal(cr.detail.outcome, 'won');
  const sol = fx(st, 'soldiers')[0]; assert.deepEqual([sol.back, sol.lost], [32, 8]);
  assert.ok(fx(st, 'res').some((e) => e.res.gold === 1600));
  assert.ok(fx(st, 'res').some((e) => e.res.food === -30));
  ok('session 2: truce needs unanimity, crusade won (40/soldier, 20% lost), relief taken, rogue votes no when targeted');
  st = await sync(D);
  assert.ok(fx(st, 'res').some((e) => e.res.food === 90));
  assert.ok(fx(st, 'buff').some((e) => e.buff === 'court_coin' && e.seasons === 8));
  const arbPay = fx(st, 'pay').find((e) => e.to === C.pid); assert.equal(arbPay.gold, 50);
  await act(D, 'paid', { effect: arbPay.id, gold: 50 });
  await refused({ action: 'send', ...id(D), to: A.pid, kind: 'gift', goods: { wood: 5 } }, 'embargo', 403);
  await act(D, 'send', { to: A.pid, kind: 'letter', text: 'Je proteste' });
  ok('relief received, coin, arbitration paid, embargo blocks goods (not letters)');
  for (const k of [B, C]) {
    st = await sync(k);
    const sp = fx(st, 'spouse')[0]; assert.ok(sp.name && sp.house && sp.names.m && sp.arms.field && !sp.sex);
    assert.ok(fx(st, 'res').some((e) => e.res.gold === 50));
  }
  assert.ok(st.alliances.some((l) => l.includes(B.pid) && l.includes(C.pid) && l[2] === 'blood'));
  assert.ok(fx(st, 'res').some((e) => e.res.gold === 50 && st.effects.indexOf(e) > 0));
  ok('royal marriage: spouses, +50 écus, blood alliance; arbitration gold to C');

  st = await sync(B);
  const loanPay = fx(st, 'pay').find((e) => e.gold === 110); assert.ok(loanPay, 'loan due');
  await act(B, 'paid', { effect: loanPay.id, gold: 100 });
  st = await sync(A);
  assert.ok(fx(st, 'line').some((e) => e.key === 'loan.unpaid')); assert.equal(st.loans[0].state, 'unpaid');
  ok('loan due: pay 110, paid 100, lender told');
  const lot = (await act(A, 'fairPost', { good: 'wood', qty: 50, price: 30 })).lot;
  await refused({ action: 'fairBuy', ...id(A), lot }, 'own_lot', 403);
  await act(B, 'fairBuy', { lot });
  const lot2 = (await act(C, 'fairPost', { good: 'stone', qty: 20, price: 10 })).lot;
  await act(C, 'fairCancel', { lot: lot2 });
  await act(C, 'fairPost', { good: 'iron', qty: 5, price: 10 }); // left unsold: comes back at the session
  st = await sync(B); assert.deepEqual(fx(st, 'res').at(-1).res, { wood: 50 });
  st = await sync(A); assert.deepEqual(fx(st, 'res').at(-1).res, { gold: 30 });
  st = await sync(C); assert.deepEqual(fx(st, 'res').at(-1).res, { stone: 20 });
  ok('fair: post, buy (not one own lot), cancel');

  await act(A, 'champion', { proposal: pTourney, name: 'Godefroy', role: 'captain', age: 25, traits: [] });
  await refused({ action: 'champion', ...id(B), proposal: pTourney, name: '', role: 'x', age: 25 }, 'bad_string');
  const pWar = await prop(A, 'war', D.pid);
  await act(A, 'engage', { proposal: pWar, soldiers: 30 });
  await act(B, 'engage', { proposal: pWar, soldiers: 5 }); // A's ally
  await act(D, 'engage', { proposal: pWar, soldiers: 5 });
  await refused({ action: 'engage', ...id(C), proposal: pWar, soldiers: 5 }, 'not_a_side', 403);
  const pConcile = await prop(D, 'concile', C.pid);
  const pTruce2 = await prop(C, 'truce');
  const pTie = await prop(B, 'knowledge');
  for (const k of [A, B, C, D]) { await vote(k, pConcile, true); await vote(k, pTruce2, true); }
  await vote(A, pTie, true); await vote(B, pTie, true); await vote(C, pTie, false); await vote(D, pTie, false);
  st = await sync(A); assert.deepEqual(st.wars[0].forces, { [A.pid]: 30, [B.pid]: 5, [D.pid]: 5 });
  ok('war declared without vote, allies engage, champion');

  // ---- phase 4
  await nextWeek();
  st = await sync(A);
  assert.ok(st.results.find((x) => x.id === pWar).detail.winner === A.pid);
  assert.ok(fx(st, 'line').some((e) => e.key === 'war.won'));
  assert.ok(fx(st, 'line').some((e) => e.key === 'tourney'));
  assert.equal(result(st, pTie).adopted, true, 'tie broken by the president');
  assert.equal(st.flags.archbishop, C.pid); assert.ok(st.flags.truceUntil >= st.week);
  assert.equal(st.fair, null);
  ok('session 3: war won, tourney, president breaks a tie, archbishop, truce by unanimity, fair closed');
  st = await sync(D);
  assert.equal(fx(st, 'pay').find((e) => e.to === A.pid).gold, 150);
  assert.deepEqual(fx(st, 'soldiers').map((e) => [e.back, e.lost]), [[4, 1]]);
  ok('war loser pays 15% of his gold, 25% lost');
  st = await sync(C);
  assert.ok(fx(st, 'buff').some((e) => e.buff === 'court_archbishop' && e.seasons > 0));
  assert.ok(fx(st, 'res').some((e) => e.res.iron === 5)); ok('unsold lot returned');
  await refused({ action: 'propose', ...id(B), kind: 'war', target: D.pid }, 'truce', 403); ok('no war during a truce');

  // ---- the mandate goes through the envoy: a king without one abstains, whatever he asked
  await act(B, 'ambassador', { who: null, orders: orders() });
  const pByEnvoy = await prop(B, 'coin');
  await vote(B, pByEnvoy, true); await vote(A, pByEnvoy, false); await vote(C, pByEnvoy, false); await vote(D, pByEnvoy, false);
  await vote(C, pByEnvoy, null); // C takes its mandate back: its friar, free on commerce, abstains
  await nextWeek();
  st = await sync(A);
  const rc = result(st, pByEnvoy);
  assert.equal(rc.detail.votes[B.pid], undefined, 'no envoy, no vote');
  assert.equal(rc.detail.votes[C.pid], undefined, 'mandate taken back');
  assert.equal(rc.detail.votes[A.pid], 'no');
  assert.equal(rc.adopted, false);
  ok('votes only through the envoy; a mandate can be taken back');

  // ---- league
  await act(A, 'league', { op: 'create', name: 'La Hanse', secret: true });
  await refused({ action: 'league', ...id(C), op: 'create', name: 'Autre' }, 'league_exists');
  await refused({ action: 'league', ...id(B), op: 'join' }, 'no_league', 404);
  st = await sync(B); assert.equal(st.league, null);
  st = await sync(D); assert.equal(st.league.name, 'La Hanse', 'the rogue sees the secret league');
  await act(A, 'league', { op: 'accept', member: B.pid });
  st = await sync(B); assert.deepEqual(st.league.members, [A.pid, B.pid]); assert.equal(st.kings.find((k) => k.pid === A.pid).league, true);
  st = await sync(C); assert.equal(st.league, null); assert.equal(st.kings.find((k) => k.pid === A.pid).league, false);
  await act(B, 'league', { op: 'leave' });
  st = await sync(A); assert.deepEqual(st.league.members, [A.pid]);
  ok('league: secret, seen by the rogue, invitation, leave');

  // ---- aid dedup, acks, leave
  await ackAll(B);
  const aid = 'a1b2c3d4e5f60718';
  await act(A, 'send', { aid, to: B.pid, kind: 'gift', gold: 10 });
  const dup = await act(A, 'send', { aid, to: B.pid, kind: 'gift', gold: 10 }); assert.equal(dup.dup, true);
  st = await sync(B); assert.equal(fx(st, 'res').length, 1);
  await refused({ action: 'sync', ...id(B), aid: 'xyz', ack: [] }, 'bad_aid');
  await ackAll(B); st = await sync(B); assert.equal(st.effects.length, 0);
  ok('aid dedup, acks clear effects');
  await act(K.E, 'leave');
  st = await sync(A); assert.equal(st.kings.length, 4);
  await refused({ action: 'sync', ...id(K.E), ack: [] }, 'auth', 403);
  ok('leave');
  console.log('ALL OK');
} catch (e) {
  console.error(e);
  console.error('court files kept in', data);
  process.exitCode = 1;
} finally {
  php.kill();
  if (!process.exitCode) rmSync(data, { recursive: true, force: true });
}
