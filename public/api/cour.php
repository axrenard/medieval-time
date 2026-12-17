<?php
// The court of kings: the shared state of a group of friends' games (docs/2026-12-17-conception-cour-des-rois.md).
// One JSON file per court, read-modify-write under flock. No accounts: a token per king, kept hashed.
declare(strict_types=1);
ini_set('display_errors', '0');
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const RES = ['wood', 'stone', 'food', 'gold', 'tools', 'wool', 'cloth', 'beer', 'iron', 'bread', 'ashlar', 'hide', 'fur', 'paper', 'spice'];
const RANKS = ['hamlet', 'village', 'bourg', 'city', 'kingdom'];
const ROLES = ['elder', 'healer', 'ambitious', 'carpenter', 'friar', 'priest', 'merchant', 'miller', 'smith', 'captain', 'rogue', 'child'];
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAIL_KINDS = ['letter', 'gift', 'loan', 'contract', 'alliance', 'help', 'pupil'];
const CATS = ['commerce', 'works', 'war', 'aid', 'dynasty'];
const KINDS = [
  'tolls' => 'commerce', 'fair' => 'commerce', 'coin' => 'commerce', 'work' => 'works',
  'truce' => 'war', 'crusade' => 'war', 'war' => 'war', 'arbitrate' => 'war', 'embargo' => 'war',
  'granary' => 'aid', 'relief' => 'aid', 'knowledge' => 'aid',
  'marriage' => 'dynasty', 'tourney' => 'dynasty', 'concile' => 'dynasty', 'president' => 'dynasty',
];
const TARGETED = ['war', 'arbitrate', 'embargo', 'relief', 'marriage', 'concile', 'president'];
const RULES = [
  'maxKings' => 8, 'proposalsPerWeek' => 2, 'toll' => 0.10,
  'ranks' => ['letters' => 'village', 'league' => 'bourg', 'council' => 'kingdom'],
  'kinds' => KINDS,
  'tolls' => ['weeks' => 4, 'buffSeasons' => 4, 'caravan' => 0.15],
  'coin' => ['buffSeasons' => 8],
  'works' => [
    'cathedral' => ['needs' => ['stone' => 400, 'wood' => 200, 'gold' => 300], 'mood' => 5],
    'university' => ['needs' => ['stone' => 250, 'paper' => 100, 'gold' => 300], 'build' => 0.15],
    'lighthouse' => ['needs' => ['stone' => 300, 'wood' => 150, 'iron' => 50]],
    'road' => ['needs' => ['stone' => 300, 'wood' => 100], 'prestige' => 2],
  ],
  'topDonorPrestige' => 3, 'carpenterGift' => 1.25,
  'truce' => ['weeks' => 4],
  'crusade' => ['strength' => 30, 'luck' => 10, 'lootPerSoldier' => 40, 'losses' => 0.20, 'smith' => 0.15, 'captain' => 0.25],
  'war' => ['tribute' => 0.15, 'prestige' => 3, 'lossesLoser' => 0.25, 'lossesWinner' => 0.10, 'luck' => 0.20, 'captain' => 0.25],
  'embargo' => ['weeks' => 4],
  'granary' => ['take' => 100, 'below' => 50, 'miller' => 1.5],
  'relief' => ['food' => 30],
  'knowledge' => ['seasons' => 4, 'tools' => 0.20, 'smith' => 2],
  'marriage' => ['gold' => 50, 'prestige' => 2, 'priest' => 2],
  'tourney' => ['first' => ['prestige' => 5, 'gold' => 100], 'second' => ['prestige' => 2]],
  'archbishop' => ['mood' => 6, 'moodFar' => 2, 'seasons' => 400],
  'president' => ['weeks' => 4, 'prestigePerWeek' => 1],
  'league' => ['dues' => 40, 'perMember' => 10, 'caravan' => 0.15],
  'ambassador' => ['ambitiousDisobey' => 0.20, 'rogueCaught' => 0.25, 'rogueLoss' => 2, 'childPrestige' => 1, 'merchantDelivery' => 0.10],
  'loan' => ['maxWeeks' => 12, 'maxRate' => 50],
  'limits' => ['letter' => 500, 'name' => 40, 'qty' => 10000, 'gold' => 100000, 'lotsPerKing' => 10],
];

final class Fail extends Exception
{
  public function __construct(public string $err, public int $status = 400) { parent::__construct($err); }
}
function fail(string $err, int $status = 400): never { throw new Fail($err, $status); }
function out(array $a): never { echo json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }

// ---- validation at the boundary

function str(mixed $v, int $max, bool $empty = true): string
{
  if (!is_string($v)) fail('bad_string');
  $s = preg_replace('/[\x00-\x1F\x7F]/u', '', $v);
  if ($s === null) fail('bad_string'); // invalid UTF-8
  $s = mb_substr(trim($s), 0, $max);
  if (!$empty && $s === '') fail('bad_string');
  return $s;
}
function int_(mixed $v, int $min, int $max): int
{
  if (!is_int($v) || $v < $min || $v > $max) fail('bad_int');
  return $v;
}
function goods(mixed $v, bool $gold = true): array
{
  if ($v === null || $v === []) return [];
  if (!is_array($v) || array_is_list($v) || count($v) > count(RES)) fail('bad_goods');
  $g = [];
  foreach ($v as $r => $n) {
    if (!in_array($r, RES, true) || (!$gold && $r === 'gold')) fail('bad_goods');
    $g[$r] = int_($n, 1, 10000);
  }
  return $g;
}
function bool_(mixed $v): bool { if (!is_bool($v)) fail('bad_bool'); return $v; }
function rankAt(array $k, string $r): bool { return array_search($k['rank'], RANKS, true) >= array_search($r, RANKS, true); }
function needRank(array $k, string $r): void { if (!rankAt($k, $r)) fail('rank', 403); }
function obj(mixed $a): mixed { return $a === [] || $a === null ? new stdClass() : $a; } // keeps empty maps as {} in JSON

/** The public profile a game sends of its king. */
function profile(mixed $v): array
{
  if (!is_array($v) || array_is_list($v)) fail('bad_king');
  $arms = $v['arms'] ?? null;
  if ($arms !== null && (!is_array($arms) || strlen((string) json_encode($arms)) > 1024)) fail('bad_arms');
  $big = fn ($n) => is_int($n) ? max(0, min($n, 1000000000)) : fail('bad_int');
  return [
    'house' => str($v['house'] ?? '', 40), 'name' => str($v['name'] ?? '', 40, false),
    'sex' => in_array($v['sex'] ?? '', ['f', 'm'], true) ? $v['sex'] : fail('bad_sex'),
    'realm' => str($v['realm'] ?? '', 40), 'rank' => in_array($v['rank'] ?? '', RANKS, true) ? $v['rank'] : fail('bad_rank'),
    'arms' => $arms === null ? null : json_decode((string) json_encode($arms), true),
    'pop' => $big($v['pop'] ?? 0), 'soldiers' => $big($v['soldiers'] ?? 0), 'gold' => $big($v['gold'] ?? 0), 'food' => $big($v['food'] ?? 0),
    'epithet' => isset($v['epithet']) ? str($v['epithet'], 40) : null,
  ];
}

// ---- storage

function dataDir(): string { return getenv('MT_COURT_DATA') ?: __DIR__ . '/data'; }
function courtCode(mixed $v): string
{
  if (!is_string($v) || !preg_match('/^[' . ALPHA . ']{6}$/', $v)) fail('bad_court');
  return $v;
}
/** Runs $fn on the court under an exclusive lock; writes it back unless $fn throws. */
function withCourt(string $code, callable $fn, bool $create = false): array
{
  $path = dataDir() . "/$code.json";
  if (!$create && !is_file($path)) fail('no_court', 404);
  $f = fopen($path, $create ? 'x+' : 'c+');
  if (!$f) fail($create ? 'exists' : 'no_court', $create ? 400 : 404);
  try {
    flock($f, LOCK_EX);
    $raw = stream_get_contents($f);
    $c = $raw ? json_decode($raw, true) : null;
    if (!$create && !is_array($c)) fail('no_court', 404);
    $r = $fn($c);
    rewind($f);
    ftruncate($f, 0);
    fwrite($f, json_encode($c, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    fflush($f);
    return $r;
  } finally {
    flock($f, LOCK_UN);
    fclose($f);
  }
}

// ---- time: a session closes each Sunday 20:00 Paris (or every MT_COURT_WEEK seconds, for tests)

function nextEnd(int $t): int
{
  $n = (int) getenv('MT_COURT_WEEK');
  if ($n > 0) return $t + $n;
  $d = (new DateTimeImmutable("@$t"))->setTimezone(new DateTimeZone('Europe/Paris'));
  $e = $d->setTime(20, 0)->modify('+' . ((7 - (int) $d->format('w')) % 7) . ' days');
  return $e->getTimestamp() > $t ? $e->getTimestamp() : $e->modify('+7 days')->getTimestamp();
}

// ---- helpers on the court

function nid(array &$c, string $p): string { return $p . (++$c['seq']); }
function fx(array &$c, string $pid, array $e): void
{
  if (!isset($c['kings'][$pid])) return;
  $e = ['id' => nid($c, 'e')] + $e;
  $c['kings'][$pid]['fx'][] = $e;
}
function logLine(array &$c, string $key, array $params = []): void
{
  $c['log'][] = ['at' => time(), 'week' => $c['week'], 'key' => $key, 'params' => $params];
  $c['log'] = array_slice($c['log'], -40);
}
function line(array &$c, string $pid, string $key, array $params = []): void { fx($c, $pid, ['kind' => 'line', 'key' => $key, 'params' => $params]); }
function prestige(array &$c, string $pid, int $n): void
{
  if (!isset($c['kings'][$pid]) || !$n) return;
  $c['kings'][$pid]['prestige'] += $n;
  fx($c, $pid, ['kind' => 'prestige', 'n' => $n]);
}
function res(array &$c, string $pid, array $res): void { if ($res) fx($c, $pid, ['kind' => 'res', 'res' => $res]); }
/** Asks a king's game to pay: the game answers with `paid`. */
function pay(array &$c, string $from, string $to, int $gold, string $why, ?string $loan = null): void
{
  if ($gold <= 0 || !isset($c['kings'][$from])) return;
  fx($c, $from, ['kind' => 'pay', 'gold' => $gold, 'to' => $to]);
  $c['debts'][end($c['kings'][$from]['fx'])['id']] = ['from' => $from, 'to' => $to, 'gold' => $gold, 'why' => $why, 'loan' => $loan];
}
function role(array $c, string $pid): ?string { return $c['kings'][$pid]['ambassador']['who']['role'] ?? null; }
function kingdoms(array $c): array { return array_keys(array_filter($c['kings'], fn ($k) => $k['rank'] === 'kingdom')); }
function allied(array $c, string $a, string $b): bool
{
  foreach ($c['alliances'] as [$x, $y]) if (($x === $a && $y === $b) || ($x === $b && $y === $a)) return true;
  return false;
}
function ally(array &$c, string $a, string $b, string $type): void
{
  $c['alliances'] = array_values(array_filter($c['alliances'], fn ($l) => !(in_array($a, $l, true) && in_array($b, $l, true))));
  $c['alliances'][] = [$a, $b, $type];
}
function inLeague(array $c, string $pid): bool { return in_array($pid, $c['league']['members'] ?? [], true); }
/** Goods sent between kings lose the toll, unless tolls are abolished, the sender's envoy is a merchant, or both are in the league. */
function tollFree(array $c, string $from, string $to): bool
{
  return $c['flags']['tollsUntil'] >= $c['week'] || role($c, $from) === 'merchant' || (inLeague($c, $from) && inLeague($c, $to));
}
function afterToll(array $goods, bool $free, float $mult = 1.0): array
{
  $out = [];
  foreach ($goods as $r => $n) if (($m = (int) floor($n * $mult * ($free ? 1 : 1 - RULES['toll']))) > 0) $out[$r] = $m;
  return $out;
}
function embargoed(array $c, string $pid): bool { return ($c['flags']['embargo'][$pid] ?? 0) >= $c['week']; }
function findIdx(array $list, string $id): int
{
  foreach ($list as $i => $x) if ($x['id'] === $id) return $i;
  fail('not_found', 404);
}
function pidOf(array $c, mixed $v): string
{
  if (!is_string($v) || !preg_match('/^[0-9a-f]{8}$/', $v) || !isset($c['kings'][$v])) fail('bad_pid');
  return $v;
}

function newCourt(string $code): array
{
  $now = time();
  return [
    'code' => $code, 'created' => $now, 'week' => 1, 'weekEnds' => nextEnd($now), 'seq' => 0,
    'kings' => [], 'mail' => [], 'loans' => [], 'contracts' => [], 'alliances' => [], 'proposals' => [], 'results' => [],
    'works' => [], 'granary' => null, 'league' => null, 'fair' => null, 'pupils' => [], 'debts' => [], 'log' => [], 'aids' => [],
    'flags' => ['truceUntil' => 0, 'tollsUntil' => 0, 'coinUntil' => 0, 'president' => null, 'presidentUntil' => 0, 'archbishop' => null, 'embargo' => []],
  ];
}
function addKing(array &$c, array $profile): array
{
  if (count($c['kings']) >= RULES['maxKings']) fail('full', 403);
  do $pid = bin2hex(random_bytes(4)); while (ctype_digit($pid)); // an all-digit key would turn into an int in PHP arrays
  $token = bin2hex(random_bytes(16));
  $c['kings'][$pid] = ['pid' => $pid, 'token' => hash('sha256', $token), 'prestige' => 0, 'seen' => time(), 'ambassador' => null, 'fx' => []] + $profile;
  logLine($c, 'join', ['pid' => $pid, 'name' => $profile['name']]);
  return [$pid, $token];
}

// ---- the council's sessions

/** How a king votes: always through his envoy (Axel, 17/12), by the king's mandate on this proposal, else by his orders; no envoy, no vote. */
function voteOf(array &$c, array $p, string $pid): ?bool
{
  $a = $c['kings'][$pid]['ambassador'];
  if (!$a) return null;
  $o = $a['orders'];
  $role = $a['who']['role'] ?? null;
  $cat = KINDS[$p['kind']];
  $hostile = in_array($p['kind'], ['arbitrate', 'embargo'], true);
  if ($p['target'] === $pid && $hostile) return false;
  if ($p['kind'] === 'arbitrate' && $p['target'] === $pid && ($p['params']['gold'] ?? 0) > $o['maxGold']) return false;
  if ($role === 'ambitious' && in_array($p['kind'], ['war', 'arbitrate'], true) && mt_rand(1, 100) <= 100 * RULES['ambassador']['ambitiousDisobey']) {
    line($c, $pid, 'disobeyed', ['name' => $a['who']['name'], 'proposal' => $p['id']]);
    return true;
  }
  if (isset($p['votes'][$pid])) return $p['votes'][$pid] === 'yes';
  if ($o['follow'] && isset($p['votes'][$o['follow']])) return $p['votes'][$o['follow']] === 'yes';
  if ($o[$cat] !== 'free') return $o[$cat] === 'yes';
  if ($p['kind'] === 'crusade' && $o['maxSoldiers'] === 0) return false;
  $truce = $p['kind'] === 'truce';
  return match ($role) {
    'merchant' => $cat === 'commerce' ? true : null,
    'carpenter' => $cat === 'works' ? true : null,
    'ambitious', 'captain' => $truce ? false : ($cat === 'war' ? true : null),
    'elder', 'healer' => $truce || $cat === 'aid' ? true : ($cat === 'war' ? false : null),
    'priest', 'friar' => $truce || $cat === 'dynasty' ? true : null,
    'miller' => $cat === 'aid' ? true : null,
    'rogue' => $p['kind'] === 'embargo',
    'child' => $cat === 'dynasty' ? true : null,
    default => null,
  };
}
function weight(array $c, array $p, string $pid): int
{
  $r = role($c, $pid);
  if (in_array($r, ['elder', 'healer'], true) && in_array($p['kind'], ['truce', 'relief'], true)) return 2;
  return $r === 'ambitious' && $p['kind'] === 'arbitrate' ? 2 : 1;
}

function resolveProposal(array &$c, array &$p): void
{
  $W = $c['week'];
  $final = [];
  $yes = $no = 0;
  foreach (kingdoms($c) as $pid) {
    $v = voteOf($c, $p, $pid);
    if ($v === null) continue;
    $final[$pid] = $v ? 'yes' : 'no';
    $v ? $yes += weight($c, $p, $pid) : $no += weight($c, $p, $pid);
  }
  $p['final'] = $final;
  $pres = $c['flags']['presidentUntil'] >= $W ? $c['flags']['president'] : null;
  $adopted = $p['kind'] === 'truce' ? $yes > 0 && $no === 0
    : ($yes > $no || ($yes === $no && $yes > 0 && $pres && ($final[$pres] ?? null) === 'yes'));
  if ($p['kind'] === 'marriage') {
    foreach ([$p['by'], $p['target']] as $k) if (($final[$k] ?? null) !== 'yes' && role($c, $k) !== 'child') $adopted = false;
  }
  if ($p['kind'] === 'concile' && !in_array(role($c, $p['target']), ['priest', 'friar'], true)) $adopted = false;
  $p['stage'] = 'done';
  $detail = ['yes' => $yes, 'no' => $no, 'votes' => obj($final)];
  if ($adopted) $detail += adopt($c, $p, $final);
  result($c, $p, $adopted, $detail);
}
function result(array &$c, array $p, bool $adopted, array $detail): void
{
  $c['results'][] = ['id' => $p['id'], 'week' => $p['week'], 'kind' => $p['kind'], 'by' => $p['by'], 'target' => $p['target'], 'params' => $p['params'], 'adopted' => $adopted, 'detail' => $detail];
  $c['results'] = array_slice($c['results'], -20);
  if (in_array($p['kind'], ['crusade', 'war', 'tourney'], true) && $p['stage'] === 'done' && isset($detail['outcome'])) return;
  $key = $adopted ? 'adopted' : 'rejected';
  logLine($c, $key, ['proposal' => $p['id'], 'kind' => $p['kind']]);
  foreach (kingdoms($c) as $pid) line($c, $pid, $key, ['proposal' => $p['id'], 'kind' => $p['kind'], 'target' => $p['target']]);
}

/** What an adopted decision does. Returns details for the result. */
function adopt(array &$c, array &$p, array $final): array
{
  $W = $c['week'];
  $R = RULES;
  $all = kingdoms($c);
  $yesK = array_keys(array_filter($final, fn ($v) => $v === 'yes'));
  $t = $p['target'];
  switch ($p['kind']) {
    case 'tolls':
      $c['flags']['tollsUntil'] = $W + $R['tolls']['weeks'];
      foreach ($all as $k) fx($c, $k, ['kind' => 'buff', 'buff' => 'court_tolls', 'seasons' => $R['tolls']['buffSeasons']]);
      break;
    case 'fair': $c['fair'] = ['until' => $W + 1, 'lots' => []]; break;
    case 'coin':
      $c['flags']['coinUntil'] = $W + $R['coin']['buffSeasons'];
      foreach ($all as $k) fx($c, $k, ['kind' => 'buff', 'buff' => 'court_coin', 'seasons' => $R['coin']['buffSeasons']]);
      break;
    case 'work':
      $w = $p['params']['work'];
      $c['works'][] = ['id' => nid($c, 'w'), 'kind' => $w, 'needs' => $R['works'][$w]['needs'], 'given' => [], 'done' => false];
      break;
    case 'truce': $c['flags']['truceUntil'] = $W + $R['truce']['weeks']; break;
    case 'crusade': case 'tourney': $p['stage'] = 'gather'; $p['resolves'] = $W + 1; break;
    case 'arbitrate':
      pay($c, $t, $p['by'], $p['params']['gold'], 'arbitrate');
      line($c, $t, 'arbitrated', ['by' => $p['by'], 'gold' => $p['params']['gold']]);
      break;
    case 'embargo': $c['flags']['embargo'][$t] = $W + $R['embargo']['weeks']; break;
    case 'granary': $c['granary'] ??= ['food' => 0, 'took' => []]; break;
    case 'relief':
      $givers = array_values(array_filter($yesK, fn ($k) => $k !== $t));
      foreach ($givers as $k) res($c, $k, ['food' => -$R['relief']['food']]);
      res($c, $t, ['food' => $R['relief']['food'] * count($givers)]);
      return ['food' => $R['relief']['food'] * count($givers)];
    case 'knowledge':
      foreach ($yesK as $k) fx($c, $k, ['kind' => 'buff', 'buff' => 'court_knowledge', 'seasons' => $R['knowledge']['seasons'] + (role($c, $k) === 'smith' ? $R['knowledge']['smith'] : 0)]);
      break;
    case 'marriage': marriage($c, $p['by'], $t); break;
    case 'concile':
      foreach ($all as $k) {
        fx($c, $k, ['kind' => 'buff', 'buff' => 'court_archbishop', 'seasons' => $k === $t ? $R['archbishop']['seasons'] : 0]);
        fx($c, $k, ['kind' => 'buff', 'buff' => 'court_archbishop_far', 'seasons' => $k === $t ? 0 : $R['archbishop']['seasons']]);
      }
      $c['flags']['archbishop'] = $t;
      break;
    case 'president':
      $c['flags']['president'] = $t;
      $c['flags']['presidentUntil'] = $W + $R['president']['weeks'];
      break;
  }
  return [];
}
function marriage(array &$c, string $a, string $b): void
{
  $R = RULES['marriage'];
  ally($c, $a, $b, 'blood');
  $names = ['f' => ['Aliénor', 'Isabeau', 'Blanche', 'Mathilde', 'Yolande', 'Constance'], 'm' => ['Guillaume', 'Thibaut', 'Raoul', 'Gauthier', 'Enguerrand', 'Hugues']];
  foreach ([[$a, $b], [$b, $a]] as [$k, $o]) {
    res($c, $k, ['gold' => $R['gold']]);
    prestige($c, $k, $R['prestige'] + (in_array(role($c, $k), ['priest', 'friar'], true) ? $R['priest'] : 0));
    // no sex: the game picks the opposite of its heir's, and the name from `names`
    $nm = ['f' => $names['f'][mt_rand(0, 5)], 'm' => $names['m'][mt_rand(0, 5)]];
    fx($c, $k, ['kind' => 'spouse', 'name' => $nm['f'], 'names' => $nm, 'house' => $c['kings'][$o]['house'], 'arms' => $c['kings'][$o]['arms'], 'king' => $o]);
  }
}

/** A crusade, a war or a tourney gathered during the week: settled at the session. */
function settle(array &$c, array &$p): void
{
  $R = RULES;
  $mult = fn ($k, $kind) => 1 + (role($c, $k) === 'captain' ? $R[$kind]['captain'] : 0) + ($kind === 'crusade' && role($c, $k) === 'smith' ? $R['crusade']['smith'] : 0);
  $home = function (string $k, int $n, float $rate) use (&$c) {
    $lost = (int) round($n * $rate);
    fx($c, $k, ['kind' => 'soldiers', 'back' => $n - $lost, 'lost' => $lost]);
    return $lost;
  };
  $p['stage'] = 'done';
  if ($p['kind'] === 'crusade') {
    $force = 0;
    foreach ($p['engaged'] as $k => $n) $force += $n * $mult($k, 'crusade');
    $need = $R['crusade']['strength'] + mt_rand(-$R['crusade']['luck'], $R['crusade']['luck']);
    $won = $force > 0 && $force >= $need;
    foreach ($p['engaged'] as $k => $n) {
      $home($k, $n, $R['crusade']['losses']);
      if ($won) res($c, $k, ['gold' => $n * $R['crusade']['lootPerSoldier']]);
      line($c, $k, $won ? 'crusade.won' : 'crusade.lost', ['soldiers' => $n]);
    }
    logLine($c, $won ? 'crusade.won' : 'crusade.lost', ['force' => (int) $force]);
    result($c, $p, true, ['outcome' => $won ? 'won' : 'lost', 'force' => round($force, 1), 'need' => $need]);
  } elseif ($p['kind'] === 'war') {
    $side = fn ($k) => $k === $p['by'] || ($k !== $p['target'] && allied($c, $k, $p['by'])) ? 'a' : 'b';
    $f = ['a' => 0, 'b' => 0];
    foreach ($p['engaged'] as $k => $n) $f[$side($k)] += $n * $mult($k, 'war');
    foreach ($f as $s => $v) $f[$s] = $v * mt_rand((int) (100 - 100 * $R['war']['luck']), (int) (100 + 100 * $R['war']['luck'])) / 100;
    $win = $f['a'] > $f['b'] ? 'a' : 'b'; // the defender holds on a tie
    [$wk, $lk] = $win === 'a' ? [$p['by'], $p['target']] : [$p['target'], $p['by']];
    foreach ($p['engaged'] as $k => $n) $home($k, $n, $side($k) === $win ? $R['war']['lossesWinner'] : $R['war']['lossesLoser']);
    if (isset($c['kings'][$lk])) pay($c, $lk, $wk, (int) floor($c['kings'][$lk]['gold'] * $R['war']['tribute']), 'war');
    prestige($c, $wk, $R['war']['prestige']);
    line($c, $wk, 'war.won', ['foe' => $lk]);
    line($c, $lk, 'war.lost', ['foe' => $wk]);
    logLine($c, 'war.won', ['winner' => $wk, 'loser' => $lk]);
    result($c, $p, true, ['outcome' => $win === 'a' ? 'attacker' : 'defender', 'winner' => $wk, 'loser' => $lk]);
  } else {
    $scores = [];
    foreach (kingdoms($c) as $k) {
      $ch = $p['champions'][$k] ?? (($a = $c['kings'][$k]['ambassador']) ? ['name' => $a['who']['name'], 'role' => $a['who']['role'], 'age' => 30] : null);
      if (!$ch) continue;
      $scores[$k] = mt_rand(1, 20) + (['captain' => 5, 'ambitious' => 3][$ch['role']] ?? 0);
      $scores[$k] += ($ch['age'] >= 18 && $ch['age'] <= 35) ? 3 : 0;
    }
    arsort($scores);
    $rank = array_keys($scores);
    if (isset($rank[0])) { prestige($c, $rank[0], $R['tourney']['first']['prestige']); res($c, $rank[0], ['gold' => $R['tourney']['first']['gold']]); }
    if (isset($rank[1])) prestige($c, $rank[1], $R['tourney']['second']['prestige']);
    foreach ($rank as $i => $k) line($c, $k, 'tourney', ['place' => $i + 1, 'winner' => $rank[0]]);
    if ($rank) logLine($c, 'tourney.won', ['winner' => $rank[0]]);
    result($c, $p, true, ['outcome' => 'done', 'ranking' => $rank, 'scores' => $scores]);
  }
}

/** The session that closes week W. */
function session(array &$c): void
{
  $W = $c['week'];
  mt_srand(crc32($c['code'] . ':' . $W));
  $R = RULES;
  foreach ($c['proposals'] as &$p) if ($p['stage'] === 'gather' && $p['resolves'] <= $W) settle($c, $p);
  foreach ($c['proposals'] as &$p) if ($p['stage'] === 'vote' && $p['week'] === $W) resolveProposal($c, $p);
  unset($p);
  $c['proposals'] = array_values(array_filter($c['proposals'], fn ($p) => $p['stage'] !== 'done'));
  if ($c['fair'] && $c['fair']['until'] <= $W) {
    foreach ($c['fair']['lots'] as $l) res($c, $l['seller'], [$l['good'] => $l['qty']]);
    $c['fair'] = null;
  }
  foreach ($c['pupils'] as $u) {
    fx($c, $u['from'], ['kind' => 'child', 'vid' => $u['child']['id'], 'trait' => 'courtly']);
    line($c, $u['to'], 'ward.host', ['name' => $u['child']['name'], 'vid' => $u['child']['id']]);
  }
  $c['pupils'] = [];
  foreach ($c['loans'] as &$l) {
    if ($l['state'] === 'accepted' && $l['due'] <= $W) { $l['state'] = 'open'; pay($c, $l['to'], $l['from'], $l['owed'], 'loan', $l['id']); }
  }
  unset($l);
  $envoys = array_keys(array_filter($c['kings'], fn ($k) => $k['ambassador'] !== null));
  foreach ($envoys as $k) {
    $r = role($c, $k);
    if ($r === 'child') prestige($c, $k, $R['ambassador']['childPrestige']);
    if ($r === 'rogue' && mt_rand(1, 100) <= 100 * $R['ambassador']['rogueCaught']) {
      prestige($c, $k, -$R['ambassador']['rogueLoss']);
      line($c, $k, 'caught', ['name' => $c['kings'][$k]['ambassador']['who']['name']]);
      logLine($c, 'caught', ['pid' => $k]);
    }
  }
  if (count($envoys) >= 2) {
    $pair = (array) array_rand(array_flip($envoys), 2);
    $kind = ['friend', 'quarrel', 'love'][mt_rand(0, 2)];
    [$a, $b] = $pair;
    $na = $c['kings'][$a]['ambassador']['who']['name'];
    $nb = $c['kings'][$b]['ambassador']['who']['name'];
    line($c, $a, "encounter.$kind", ['name' => $na, 'other' => $nb, 'king' => $b]);
    line($c, $b, "encounter.$kind", ['name' => $nb, 'other' => $na, 'king' => $a]);
    logLine($c, "encounter.$kind", ['a' => $a, 'b' => $b]);
  }
  if ($c['flags']['president'] && $c['flags']['presidentUntil'] >= $W) prestige($c, $c['flags']['president'], $R['president']['prestigePerWeek']);
  if ($c['granary']) $c['granary']['took'] = [];
  $c['week'] = $W + 1;
}
function catchUp(array &$c): void
{
  for ($i = 0; $i < 60 && time() >= $c['weekEnds']; $i++) {
    // a bug in one session must not block the court for good: that session is skipped (logged), the week moves on
    $before = $c;
    try { session($c); } catch (Throwable $e) { error_log('cour.php session: ' . $e->getMessage() . ' @' . $e->getLine()); $c = $before; $c['week']++; }
    $c['weekEnds'] = nextEnd($c['weekEnds']);
  }
  if (time() >= $c['weekEnds']) $c['weekEnds'] = nextEnd(time()); // a court left alone for more than a year
  mt_srand(crc32($c['code'] . ':' . $c['week'] . ':' . $c['seq']));
}

// ---- what a king sees

function view(array $c, string $me): array
{
  $rogue = role($c, $me) === 'rogue';
  $lg = $c['league'];
  $seeLeague = $lg && (!$lg['secret'] || in_array($me, $lg['members'], true) || $rogue);
  $kings = [];
  foreach ($c['kings'] as $k) {
    $a = $k['ambassador'];
    $kings[] = [
      'pid' => $k['pid'], 'house' => $k['house'], 'name' => $k['name'], 'sex' => $k['sex'], 'realm' => $k['realm'], 'rank' => $k['rank'],
      'arms' => $k['arms'], 'pop' => $k['pop'], 'soldiers' => $k['soldiers'], 'prestige' => $k['prestige'], 'seen' => $k['seen'], 'epithet' => $k['epithet'],
      'ambassador' => $a && $a['who'] ? ['name' => $a['who']['name'], 'role' => $a['who']['role'], 'sex' => $a['who']['sex']] : null,
      'league' => $seeLeague && in_array($k['pid'], $lg['members'], true),
    ] + ($a && ($k['pid'] === $me || $rogue) ? ['orders' => $a['orders']] : []);
  }
  $mine = fn ($x) => $x['from'] === $me || $x['to'] === $me;
  $props = array_map(fn ($p) => [
    'id' => $p['id'], 'week' => $p['week'], 'by' => $p['by'], 'kind' => $p['kind'], 'target' => $p['target'], 'params' => obj($p['params']),
    // the mandates stay between a king and his envoy until the session closes (the rogue reads them all)
    'votes' => obj($p['final'] ?? ($rogue ? $p['votes'] : array_intersect_key($p['votes'], [$me => 1]))), 'engaged' => obj($p['engaged']), 'champions' => obj($p['champions']), 'stage' => $p['stage'],
  ], $c['proposals']);
  $wars = [];
  foreach ($c['proposals'] as $p) if ($p['kind'] === 'war') $wars[] = ['id' => $p['id'], 'a' => $p['by'], 'b' => $p['target'], 'week' => $p['week'], 'forces' => obj($p['engaged'])];
  $mail = array_values(array_filter($c['mail'], $mine));
  return [
    'code' => $c['code'], 'week' => $c['week'], 'weekEnds' => $c['weekEnds'], 'now' => time(),
    'kings' => $kings,
    'mail' => array_map(fn ($m) => ['goods' => obj($m['goods']), 'terms' => obj($m['terms'])] + $m, array_slice($mail, -100)),
    'contracts' => array_values(array_filter($c['contracts'], $mine)),
    'loans' => array_values(array_filter($c['loans'], $mine)),
    'alliances' => $c['alliances'],
    'proposals' => $props,
    'results' => array_map(fn ($r) => ['params' => obj($r['params']), 'detail' => obj($r['detail'])] + $r, $c['results']),
    'works' => array_map(fn ($w) => ['given' => obj($w['given'])] + $w, $c['works']),
    'granary' => $c['granary'] ? ['food' => $c['granary']['food']] : null,
    'fair' => $c['fair'],
    'league' => $seeLeague ? $lg : null,
    'flags' => ['embargo' => obj($c['flags']['embargo'])] + $c['flags'],
    'wars' => $wars,
    'log' => $c['log'],
    'effects' => $c['kings'][$me]['fx'],
    'rules' => RULES,
  ];
}

// ---- actions

function aSend(array &$c, string $me, array $in): array
{
  $k = $c['kings'][$me];
  needRank($k, 'village');
  $to = pidOf($c, $in['to'] ?? null);
  if ($to === $me) fail('self');
  needRank($c['kings'][$to], 'village');
  $kind = in_array($in['kind'] ?? '', MAIL_KINDS, true) ? $in['kind'] : fail('bad_kind');
  $text = str($in['text'] ?? '', RULES['limits']['letter']);
  $goods = goods($in['goods'] ?? []);
  $gold = int_($in['gold'] ?? 0, 0, 100000);
  $tin = $in['terms'] ?? [];
  if (!is_array($tin)) fail('bad_terms');
  if (($goods || $gold) && !in_array($kind, ['gift', 'loan'], true)) fail('no_goods_here');
  if (($goods || $gold) && embargoed($c, $me)) fail('embargo', 403);
  $terms = [];
  $state = 'sent';
  if ($kind === 'gift') {
    if (!$goods && !$gold) fail('empty_gift');
    $all = $goods;
    if ($gold) $all['gold'] = ($all['gold'] ?? 0) + $gold;
    res($c, $to, afterToll($all, tollFree($c, $me, $to)));
    $state = 'accepted';
  } elseif ($kind === 'loan') {
    if ($goods || !$gold) fail('loan_gold');
    $terms = ['weeks' => int_($tin['weeks'] ?? null, 1, RULES['loan']['maxWeeks']), 'rate' => int_($tin['rate'] ?? null, 0, RULES['loan']['maxRate'])];
  } elseif ($kind === 'contract') {
    $good = in_array($tin['good'] ?? '', RES, true) && $tin['good'] !== 'gold' ? $tin['good'] : fail('bad_good');
    $terms = ['good' => $good, 'qty' => int_($tin['qty'] ?? null, 1, 10000), 'seasons' => int_($tin['seasons'] ?? null, 1, 40), 'price' => int_($tin['price'] ?? null, 0, 100000)];
  } elseif ($kind === 'pupil') {
    $ch = $tin['child'] ?? null;
    if (!is_array($ch)) fail('bad_child');
    $terms = ['child' => ['id' => int_($ch['id'] ?? null, 0, PHP_INT_MAX), 'name' => str($ch['name'] ?? '', 40, false),
      'sex' => in_array($ch['sex'] ?? '', ['f', 'm'], true) ? $ch['sex'] : fail('bad_sex'), 'age' => int_($ch['age'] ?? null, 0, 30)]];
  } elseif ($kind === 'help' || $kind === 'letter' || $kind === 'alliance') {
    if ($kind === 'letter' && $text === '') fail('empty_letter');
  }
  $m = ['id' => nid($c, 'm'), 'from' => $me, 'to' => $to, 'at' => time(), 'week' => $c['week'], 'kind' => $kind, 'text' => $text, 'goods' => $goods, 'gold' => $gold, 'terms' => $terms, 'state' => $state];
  $c['mail'][] = $m;
  // shortcut: old answered mail is dropped past 300 letters, keep open ones
  if (count($c['mail']) > 300) $c['mail'] = array_values(array_filter($c['mail'], fn ($x, $i) => $x['state'] === 'sent' && in_array($x['kind'], ['loan', 'contract', 'alliance', 'pupil'], true) || $i >= count($c['mail']) - 300, ARRAY_FILTER_USE_BOTH));
  return ['mail' => $m['id']];
}

function aAnswer(array &$c, string $me, array $in): array
{
  $i = findIdx($c['mail'], (string) ($in['mail'] ?? ''));
  $m = &$c['mail'][$i];
  $yes = bool_($in['yes'] ?? null);
  if ($m['to'] !== $me || $m['state'] !== 'sent' || !in_array($m['kind'], ['loan', 'contract', 'alliance', 'pupil'], true)) fail('not_open');
  $m['state'] = $yes ? 'accepted' : 'refused';
  $from = $m['from'];
  if (!isset($c['kings'][$from])) { $m['state'] = 'refused'; return []; }
  $t = $m['terms'];
  switch ($m['kind']) {
    case 'loan':
      if (!$yes) { res($c, $from, ['gold' => $m['gold']]); break; }
      res($c, $me, ['gold' => $m['gold']]);
      $c['loans'][] = ['id' => nid($c, 'l'), 'from' => $from, 'to' => $me, 'gold' => $m['gold'], 'rate' => $t['rate'], 'due' => $c['week'] + $t['weeks'],
        'owed' => (int) round($m['gold'] * (1 + $t['rate'] / 100)), 'state' => 'accepted'];
      break;
    case 'contract':
      if ($yes) $c['contracts'][] = ['id' => nid($c, 'c'), 'from' => $from, 'to' => $me, 'good' => $t['good'], 'qty' => $t['qty'], 'seasons' => $t['seasons'], 'left' => $t['seasons'], 'price' => $t['price'], 'active' => true];
      break;
    case 'alliance':
      if ($yes) ally($c, $from, $me, 'defense');
      break;
    case 'pupil':
      if ($yes) { $c['pupils'][] = ['from' => $from, 'to' => $me, 'child' => $t['child']]; fx($c, $me, ['kind' => 'guest', 'villager' => $t['child']]); }
      else fx($c, $from, ['kind' => 'child', 'vid' => $t['child']['id'], 'trait' => null]);
      break;
  }
  return [];
}

function aDeliver(array &$c, string $me, array $in): array
{
  $i = findIdx($c['contracts'], (string) ($in['contract'] ?? ''));
  $k = &$c['contracts'][$i];
  if ($k['from'] !== $me || !$k['active'] || $k['left'] <= 0) fail('not_open');
  if (embargoed($c, $me)) fail('embargo', 403);
  $bonus = role($c, $me) === 'merchant' ? 1 + RULES['ambassador']['merchantDelivery'] : 1.0;
  res($c, $k['to'], afterToll([$k['good'] => $k['qty']], tollFree($c, $me, $k['to']), $bonus));
  pay($c, $k['to'], $me, $k['price'], 'contract');
  $k['left']--;
  $k['active'] = $k['left'] > 0;
  return [];
}

function aPaid(array &$c, string $me, array $in): array
{
  $id = (string) ($in['effect'] ?? '');
  $d = $c['debts'][$id] ?? null;
  if (!$d || $d['from'] !== $me) fail('not_found', 404);
  $gold = int_($in['gold'] ?? null, 0, $d['gold']);
  unset($c['debts'][$id]);
  res($c, $d['to'], ['gold' => $gold]);
  if ($d['loan']) {
    foreach ($c['loans'] as &$l) if ($l['id'] === $d['loan']) $l['state'] = $gold >= $d['gold'] ? 'paid' : 'unpaid';
    unset($l);
    if ($gold < $d['gold']) line($c, $d['to'], 'loan.unpaid', ['by' => $me, 'gold' => $d['gold'] - $gold]);
  }
  return [];
}

function aPropose(array &$c, string $me, array $in): array
{
  needRank($c['kings'][$me], 'kingdom');
  $kind = is_string($in['kind'] ?? null) && isset(KINDS[$in['kind']]) ? $in['kind'] : fail('bad_kind');
  if (count(array_filter($c['proposals'], fn ($p) => $p['by'] === $me && $p['week'] === $c['week'])) >= RULES['proposalsPerWeek']) fail('too_many', 403);
  $target = null;
  if (in_array($kind, TARGETED, true)) {
    $target = pidOf($c, $in['target'] ?? null);
    needRank($c['kings'][$target], 'kingdom');
    if ($target === $me && in_array($kind, ['war', 'arbitrate', 'embargo', 'marriage'], true)) fail('self');
  }
  $pin = $in['params'] ?? [];
  if (!is_array($pin)) fail('bad_params');
  $params = [];
  if ($kind === 'work') {
    $w = is_string($pin['work'] ?? null) && isset(RULES['works'][$pin['work']]) ? $pin['work'] : fail('bad_work');
    foreach ($c['works'] as $x) if ($x['kind'] === $w) fail('work_exists');
    $params = ['work' => $w];
  }
  if ($kind === 'arbitrate') $params = ['gold' => int_($pin['gold'] ?? null, 1, 100000), 'reason' => str($pin['reason'] ?? '', 100)];
  if ($kind === 'granary' && $c['granary']) fail('granary_exists');
  if ($kind === 'concile' && !in_array(role($c, $target), ['priest', 'friar'], true)) fail('not_eligible');
  if ($kind === 'war' && $c['flags']['truceUntil'] >= $c['week']) fail('truce', 403);
  $p = ['id' => nid($c, 'p'), 'week' => $c['week'], 'by' => $me, 'kind' => $kind, 'target' => $target, 'params' => $params, 'votes' => [], 'engaged' => [], 'champions' => [], 'stage' => 'vote'];
  if ($kind === 'war') { // no vote: the armies gather until the session
    $p['stage'] = 'gather';
    $p['resolves'] = $c['week'];
    line($c, $target, 'war.declared', ['by' => $me]);
  }
  $c['proposals'][] = $p;
  logLine($c, 'propose', ['proposal' => $p['id'], 'kind' => $kind, 'by' => $me, 'target' => $target]);
  return ['proposal' => $p['id']];
}

function &proposal(array &$c, mixed $id, string $stage): array
{
  $i = findIdx($c['proposals'], (string) $id);
  if ($c['proposals'][$i]['stage'] !== $stage) fail('not_open');
  return $c['proposals'][$i];
}

function aVote(array &$c, string $me, array $in): array
{
  needRank($c['kings'][$me], 'kingdom');
  $p = &proposal($c, $in['proposal'] ?? '', 'vote');
  // the king's mandate to his envoy on this proposal (null: back to his standing orders)
  if (($in['yes'] ?? null) === null) unset($p['votes'][$me]);
  else $p['votes'][$me] = bool_($in['yes']) ? 'yes' : 'no';
  logLine($c, 'vote', ['proposal' => $p['id'], 'pid' => $me]);
  return [];
}

function aEngage(array &$c, string $me, array $in): array
{
  $p = &proposal($c, $in['proposal'] ?? '', 'gather');
  $n = int_($in['soldiers'] ?? null, 1, 10000);
  if ($p['kind'] === 'crusade' && ($p['final'][$me] ?? null) !== 'yes') fail('not_yes', 403);
  if ($p['kind'] === 'war') {
    $a = $me === $p['by'] || allied($c, $me, $p['by']);
    $b = $me === $p['target'] || allied($c, $me, $p['target']);
    if ($a === $b) fail('not_a_side', 403);
  }
  if ($p['kind'] === 'tourney') fail('bad_kind');
  $p['engaged'][$me] = ($p['engaged'][$me] ?? 0) + $n;
  return [];
}

function aChampion(array &$c, string $me, array $in): array
{
  $p = &proposal($c, $in['proposal'] ?? '', 'gather');
  if ($p['kind'] !== 'tourney') fail('bad_kind');
  needRank($c['kings'][$me], 'kingdom');
  $traits = $in['traits'] ?? [];
  if (!is_array($traits) || !array_is_list($traits) || count($traits) > 8) fail('bad_traits');
  $p['champions'][$me] = ['name' => str($in['name'] ?? '', 40, false), 'role' => str($in['role'] ?? '', 20),
    'age' => int_($in['age'] ?? null, 10, 100), 'traits' => array_map(fn ($t) => str($t, 20), $traits)];
  return [];
}

function aContribute(array &$c, string $me, array $in): array
{
  needRank($c['kings'][$me], 'kingdom');
  $i = findIdx($c['works'], (string) ($in['work'] ?? ''));
  $w = &$c['works'][$i];
  if ($w['done']) fail('done');
  $goods = goods($in['goods'] ?? null);
  if (!$goods) fail('bad_goods');
  $mult = role($c, $me) === 'carpenter' ? RULES['carpenterGift'] : 1;
  foreach ($goods as $r => $n) {
    if (!isset($w['needs'][$r])) continue; // shortcut: goods the work does not need are lost, the client only offers needed ones
    $w['given'][$me][$r] = ($w['given'][$me][$r] ?? 0) + (int) floor($n * $mult);
  }
  $sum = fn ($r) => array_sum(array_map(fn ($g) => $g[$r] ?? 0, $w['given']));
  $w['done'] = !array_filter(array_keys($w['needs']), fn ($r) => $sum($r) < $w['needs'][$r]);
  if ($w['done']) {
    $tot = array_map('array_sum', $w['given']);
    arsort($tot);
    foreach (array_keys($w['given']) as $k) {
      fx($c, $k, ['kind' => 'flag', 'flag' => 'court_' . $w['kind'], 'on' => true]);
      if ($w['kind'] === 'road') prestige($c, $k, RULES['works']['road']['prestige']);
      line($c, $k, 'work.done', ['work' => $w['kind']]);
    }
    prestige($c, (string) array_key_first($tot), RULES['topDonorPrestige']);
    logLine($c, 'work.done', ['work' => $w['kind'], 'top' => array_key_first($tot)]);
  }
  return [];
}

function aGranary(array &$c, string $me, array $in): array
{
  needRank($c['kings'][$me], 'kingdom');
  if (!$c['granary']) fail('no_granary', 404);
  $g = &$c['granary'];
  if (isset($in['put'])) $g['food'] += int_($in['put'], 1, 10000);
  if (isset($in['take'])) {
    $n = int_($in['take'], 1, 10000);
    $max = (int) floor(RULES['granary']['take'] * (role($c, $me) === 'miller' ? RULES['granary']['miller'] : 1));
    if ($c['kings'][$me]['food'] >= RULES['granary']['below']) fail('not_hungry', 403);
    if (isset($g['took'][$me])) fail('already_took', 403);
    if ($n > $max || $n > $g['food']) fail('too_much');
    $g['food'] -= $n;
    $g['took'][$me] = $n;
    res($c, $me, ['food' => $n]);
  }
  return [];
}

function aAmbassador(array &$c, string $me, array $in): array
{
  $who = $in['who'] ?? null;
  $o = $in['orders'] ?? null;
  if (!is_array($o)) fail('bad_orders');
  $orders = [];
  foreach (CATS as $cat) $orders[$cat] = in_array($o[$cat] ?? 'free', ['yes', 'no', 'free'], true) ? ($o[$cat] ?? 'free') : fail('bad_orders');
  $orders['follow'] = ($o['follow'] ?? null) === null ? null : pidOf($c, $o['follow']);
  $orders['maxSoldiers'] = int_($o['maxSoldiers'] ?? 0, 0, 10000);
  $orders['maxGold'] = int_($o['maxGold'] ?? 0, 0, 100000);
  if ($who === null) { $c['kings'][$me]['ambassador'] = null; return []; }
  if (!is_array($who)) fail('bad_who');
  $role = $who['role'] ?? $who['kind'] ?? null;
  if (!in_array($role, ROLES, true)) fail('bad_role');
  $traits = $who['traits'] ?? [];
  if (!is_array($traits) || !array_is_list($traits) || count($traits) > 8) fail('bad_traits');
  $c['kings'][$me]['ambassador'] = ['who' => ['name' => str($who['name'] ?? '', 40, false), 'role' => $role,
    'sex' => in_array($who['sex'] ?? 'm', ['f', 'm'], true) ? ($who['sex'] ?? 'm') : fail('bad_sex'), 'traits' => array_map(fn ($t) => str($t, 20), $traits)], 'orders' => $orders];
  return [];
}

function fairOpen(array $c): void { if (!$c['fair'] || $c['fair']['until'] < $c['week']) fail('no_fair', 403); }
function aFairPost(array &$c, string $me, array $in): array
{
  fairOpen($c);
  needRank($c['kings'][$me], 'kingdom');
  $good = in_array($in['good'] ?? '', RES, true) && $in['good'] !== 'gold' ? $in['good'] : fail('bad_good');
  if (count(array_filter($c['fair']['lots'], fn ($l) => $l['seller'] === $me)) >= RULES['limits']['lotsPerKing']) fail('too_many', 403);
  $lot = ['id' => nid($c, 'f'), 'seller' => $me, 'good' => $good, 'qty' => int_($in['qty'] ?? null, 1, 10000), 'price' => int_($in['price'] ?? null, 0, 100000)];
  $c['fair']['lots'][] = $lot;
  return ['lot' => $lot['id']];
}
function aFairBuy(array &$c, string $me, array $in): array
{
  fairOpen($c);
  $i = findIdx($c['fair']['lots'], (string) ($in['lot'] ?? ''));
  $l = $c['fair']['lots'][$i];
  if ($l['seller'] === $me) fail('own_lot', 403);
  array_splice($c['fair']['lots'], $i, 1);
  res($c, $me, [$l['good'] => $l['qty']]);
  res($c, $l['seller'], ['gold' => $l['price']]);
  return [];
}
function aFairCancel(array &$c, string $me, array $in): array
{
  fairOpen($c);
  $i = findIdx($c['fair']['lots'], (string) ($in['lot'] ?? ''));
  $l = $c['fair']['lots'][$i];
  if ($l['seller'] !== $me) fail('not_yours', 403);
  array_splice($c['fair']['lots'], $i, 1);
  res($c, $me, [$l['good'] => $l['qty']]);
  return [];
}

function aLeague(array &$c, string $me, array $in): array
{
  needRank($c['kings'][$me], 'bourg');
  $op = $in['op'] ?? '';
  $lg = &$c['league'];
  $member = $lg && in_array($me, $lg['members'], true);
  switch ($op) {
    case 'create':
      if ($lg) fail('league_exists');
      $lg = ['name' => str($in['name'] ?? '', 40, false), 'secret' => bool_($in['secret'] ?? false), 'founder' => $me, 'members' => [$me], 'pending' => []];
      if (!$lg['secret']) logLine($c, 'league', ['name' => $lg['name']]);
      break;
    case 'join':
      if (!$lg || ($lg['secret'] && role($c, $me) !== 'rogue')) fail('no_league', 404);
      if ($member || in_array($me, $lg['pending'], true)) fail('already');
      $lg['pending'][] = $me;
      break;
    case 'accept':
      if (!$member) fail('not_member', 403);
      $pid = pidOf($c, $in['member'] ?? null); // not `pid`: that field is the caller's identity
      if (in_array($pid, $lg['members'], true)) fail('already');
      // a secret league is not seen: its members invite directly
      if (!in_array($pid, $lg['pending'], true) && !$lg['secret']) fail('not_pending');
      needRank($c['kings'][$pid], 'bourg');
      $lg['pending'] = array_values(array_diff($lg['pending'], [$pid]));
      $lg['members'][] = $pid;
      break;
    case 'leave':
      if (!$member && !in_array($me, $lg['pending'] ?? [], true)) fail('not_member', 403);
      $lg['members'] = array_values(array_diff($lg['members'], [$me]));
      $lg['pending'] = array_values(array_diff($lg['pending'], [$me]));
      if (!$lg['members']) $lg = null;
      break;
    default: fail('bad_op');
  }
  return [];
}

function aLeave(array &$c, string $me): array
{
  unset($c['kings'][$me]);
  if ($c['league']) {
    $c['league']['members'] = array_values(array_diff($c['league']['members'], [$me]));
    $c['league']['pending'] = array_values(array_diff($c['league']['pending'], [$me]));
    if (!$c['league']['members']) $c['league'] = null;
  }
  $c['alliances'] = array_values(array_filter($c['alliances'], fn ($l) => !in_array($me, $l, true)));
  logLine($c, 'leave', ['pid' => $me]);
  return [];
}

function aSync(array &$c, string $me, array $in): array
{
  if (isset($in['king'])) $c['kings'][$me] = profile($in['king']) + $c['kings'][$me];
  $ack = $in['ack'] ?? [];
  if (!is_array($ack) || !array_is_list($ack) || count($ack) > 1000) fail('bad_ack');
  $ack = array_flip(array_filter($ack, 'is_string'));
  $c['kings'][$me]['fx'] = array_values(array_filter($c['kings'][$me]['fx'], fn ($e) => !isset($ack[$e['id']])));
  return [];
}

const ACTIONS = [
  'sync' => 'aSync', 'send' => 'aSend', 'answer' => 'aAnswer', 'deliver' => 'aDeliver', 'paid' => 'aPaid',
  'propose' => 'aPropose', 'vote' => 'aVote', 'engage' => 'aEngage', 'champion' => 'aChampion', 'contribute' => 'aContribute',
  'granary' => 'aGranary', 'ambassador' => 'aAmbassador', 'fairPost' => 'aFairPost', 'fairBuy' => 'aFairBuy', 'fairCancel' => 'aFairCancel',
  'league' => 'aLeague', 'leave' => 'aLeave',
];

function handle(array $in): array
{
  $action = $in['action'] ?? null;
  if ($action === 'create') {
    $profile = profile($in['king'] ?? null);
    @mkdir(dataDir(), 0700, true);
    // a free host: a bounded number of courts (friends' games, not a public service)
    if (count(glob(dataDir() . '/*.json') ?: []) >= 300) fail('full', 403);
    for ($try = 0; $try < 20; $try++) {
      $code = '';
      for ($i = 0; $i < 6; $i++) $code .= ALPHA[random_int(0, 31)];
      if (is_file(dataDir() . "/$code.json")) continue;
      return withCourt($code, function (&$c) use ($code, $profile) {
        $c = newCourt($code);
        [$pid, $token] = addKing($c, $profile);
        return ['court' => $code, 'pid' => $pid, 'token' => $token, 'state' => view($c, $pid)];
      }, true);
    }
    fail('no_code');
  }
  if ($action !== 'join' && !isset(ACTIONS[$action ?? ''])) fail('bad_action');
  $code = courtCode($in['court'] ?? null);
  return withCourt($code, function (&$c) use ($in, $action, $code) {
    catchUp($c);
    if ($action === 'join') {
      [$pid, $token] = addKing($c, profile($in['king'] ?? null));
      return ['court' => $code, 'pid' => $pid, 'token' => $token, 'state' => view($c, $pid)];
    }
    $pid = $in['pid'] ?? null;
    $tok = $in['token'] ?? null;
    if (!is_string($pid) || !is_string($tok) || !preg_match('/^[0-9a-f]{32}$/', $tok) || !isset($c['kings'][$pid])
      || !hash_equals($c['kings'][$pid]['token'], hash('sha256', $tok))) fail('auth', 403);
    $aid = $in['aid'] ?? null;
    if ($aid !== null && (!is_string($aid) || !preg_match('/^[0-9a-f]{16}$/', $aid))) fail('bad_aid');
    if ($aid !== null && in_array($aid, $c['aids'], true)) return ['dup' => true];
    $c['kings'][$pid]['seen'] = time();
    $r = (ACTIONS[$action])($c, $pid, $in);
    if ($aid !== null) $c['aids'] = array_slice([...$c['aids'], $aid], -500);
    if ($action === 'leave') return $r;
    return $r + ['state' => view($c, $pid)];
  });
}

try {
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); out(['ok' => false, 'error' => 'method']); }
  if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 65536) fail('too_big');
  $raw = file_get_contents('php://input', false, null, 0, 65537);
  if ($raw === false || strlen($raw) > 65536) fail('too_big');
  $in = json_decode($raw, true, 32);
  if (!is_array($in) || array_is_list($in)) fail('bad_json');
  out(['ok' => true] + handle($in));
} catch (Fail $e) {
  http_response_code($e->status);
  out(['ok' => false, 'error' => $e->err]);
} catch (Throwable $e) {
  error_log('cour.php: ' . $e->getMessage() . ' @' . $e->getLine());
  http_response_code(500);
  out(['ok' => false, 'error' => 'server']);
}
