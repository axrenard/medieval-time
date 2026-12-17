// The house's coat of arms: a field (plain or parted), an ordinary, a charge, a motto. Pure data, no drawing.
import type { Rng } from '../sim/rng';

export const METALS = ['or', 'argent'] as const;
export const COLOURS = ['gueules', 'azur', 'sinople', 'sable', 'pourpre'] as const;
export const TINCTURES = [...METALS, ...COLOURS] as const;
export type Tincture = (typeof TINCTURES)[number];
export const FIELDS = ['plain', 'party', 'fess', 'bend', 'quarterly'] as const;
export type Field = (typeof FIELDS)[number];
export const ORDINARIES = ['none', 'bend', 'fess', 'pale', 'chevron', 'cross', 'saltire'] as const;
export type Ordinary = (typeof ORDINARIES)[number];
export const CHARGES = ['none', 'lion', 'eagle', 'tower', 'wheat', 'tree', 'key', 'star', 'lily', 'fish'] as const;
export type Charge = (typeof CHARGES)[number];
export const MOTTO_MAX = 40;

export interface Arms {
  field: Field;
  /** the field's tinctures; the second only shows on a parted field */
  tinctures: [Tincture, Tincture];
  ordinary: Ordinary; ordinaryTincture: Tincture;
  charge: Charge; chargeTincture: Tincture;
  motto: string;
}

export const isMetal = (t: Tincture) => (METALS as readonly string[]).includes(t);

/**
 * The rule of tincture: no colour on colour, no metal on metal. The ordinary lies on the field; the charge on the ordinary
 * if there is one, else on the field. A parted field is exempt (heraldry allows it): there the piece only has to differ from both.
 */
export function tinctureOk(a: Arms, part: 'second' | 'ordinary' | 'charge', t: Tincture): boolean {
  if (part === 'second') return t !== a.tinctures[0];
  if (part === 'ordinary') return onField(a, t);
  return a.ordinary === 'none' ? onField(a, t) : isMetal(t) !== isMetal(a.ordinaryTincture);
}
const onField = (a: Arms, t: Tincture) =>
  a.field === 'plain' ? isMetal(t) !== isMetal(a.tinctures[0]) : t !== a.tinctures[0] && t !== a.tinctures[1];

export const armsValid = (a: Arms): boolean =>
  (a.field === 'plain' || tinctureOk(a, 'second', a.tinctures[1]))
  && (a.ordinary === 'none' || tinctureOk(a, 'ordinary', a.ordinaryTincture))
  && (a.charge === 'none' || tinctureOk(a, 'charge', a.chargeTincture));

/** The same arms, each tincture that breaks the rule replaced by the first one allowed (field first, then ordinary, then charge). */
export function fixTincture(a: Arms): Arms {
  const b: Arms = { ...a, tinctures: [...a.tinctures] };
  const fix = (part: 'second' | 'ordinary' | 'charge', t: Tincture) => (tinctureOk(b, part, t) ? t : TINCTURES.find((x) => tinctureOk(b, part, x))!);
  b.tinctures[1] = fix('second', b.tinctures[1]);
  b.ordinaryTincture = fix('ordinary', b.ordinaryTincture);
  b.chargeTincture = fix('charge', b.chargeTincture);
  return b;
}

/** Random arms, always valid: a metal and a colour on the field, an ordinary one time in two, a charge most times. */
export function randomArms(rng: Rng): Arms {
  const metalFirst = rng.chance(0.5);
  const t1: Tincture = metalFirst ? rng.pick(METALS) : rng.pick(COLOURS);
  const t2: Tincture = metalFirst ? rng.pick(COLOURS) : rng.pick(METALS);
  const field = rng.chance(0.55) ? 'plain' : rng.pick(FIELDS.slice(1));
  const a: Arms = {
    field, tinctures: [t1, t2],
    ordinary: rng.chance(0.5) ? 'none' : rng.pick(ORDINARIES.slice(1)), ordinaryTincture: t2,
    charge: rng.chance(0.2) ? 'none' : rng.pick(CHARGES.slice(1)), chargeTincture: t2,
    motto: '',
  };
  const allowed = (part: 'ordinary' | 'charge') => TINCTURES.filter((t) => tinctureOk(a, part, t));
  a.ordinaryTincture = rng.pick(allowed('ordinary'));
  a.chargeTincture = rng.pick(allowed('charge'));
  return a;
}

/** Arms read from a save or another player: well formed and valid, else null (never trusted as they come). */
export function cleanArms(x: unknown): Arms | null {
  const o = x as Partial<Arms> | null;
  const isT = (t: unknown): t is Tincture => (TINCTURES as readonly unknown[]).includes(t);
  if (!o || typeof o !== 'object' || !Array.isArray(o.tinctures) || o.tinctures.length !== 2 || !o.tinctures.every(isT)) return null;
  if (!(FIELDS as readonly unknown[]).includes(o.field) || !(ORDINARIES as readonly unknown[]).includes(o.ordinary) || !(CHARGES as readonly unknown[]).includes(o.charge)) return null;
  if (!isT(o.ordinaryTincture) || !isT(o.chargeTincture)) return null;
  const a: Arms = { field: o.field!, tinctures: [o.tinctures[0], o.tinctures[1]], ordinary: o.ordinary!, ordinaryTincture: o.ordinaryTincture, charge: o.charge!, chargeTincture: o.chargeTincture,
    motto: typeof o.motto === 'string' ? o.motto.slice(0, MOTTO_MAX) : '' };
  return armsValid(a) ? a : null;
}
