// The coat of arms on the page (inline SVG) and its editor.
import { CHARGES, FIELDS, fixTincture, MOTTO_MAX, ORDINARIES, randomArms, tinctureOk, TINCTURES, type Arms, type Tincture } from '../content/arms';
import { armsSvgString, TINCTURE_COLOURS, type ArmsDrawOptions } from '../content/armsSvg';
import { t } from '../i18n/t';
import { createRng } from '../sim/rng';
import { h } from './dom';

/** The arms as an inline SVG element (the string holds only looked-up colours and numbers). */
export function armsSvg(arms: Arms, opts: ArmsDrawOptions): SVGSVGElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = armsSvgString(arms, opts);
  const svg = tpl.content.firstElementChild as SVGSVGElement;
  svg.setAttribute('class', 'arms');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t('arms.title'));
  return svg;
}

/** Two houses' arms quartered (a royal marriage): ours in the 1st and 4th quarters. */
export const armsQuartered = (a: Arms, b: Arms, opts: ArmsDrawOptions): SVGSVGElement => armsSvg(a, { ...opts, quarter: b });

export const randomArmsNow = (): Arms => randomArms(createRng((Math.random() * 2 ** 32) >>> 0));

export interface ArmsChoice { arms: Arms; house: string }

/** The editor: a live preview, a picker for each part (forbidden tinctures greyed), « Au hasard », the motto and the house's name. */
export function mountArmsEditor(host: HTMLElement, init: ArmsChoice, onChange: (c: ArmsChoice) => void, opts: { rank?: string; housePlaceholder?: string } = {}): void {
  let arms = fixTincture(init.arms);
  const preview = h('div', { class: 'arms-preview' });
  const parts = h('div', { class: 'arms-parts' });
  const motto = h('input', { type: 'text', id: 'arms-motto', maxlength: MOTTO_MAX, autocomplete: 'off', value: arms.motto });
  const house = h('input', { type: 'text', id: 'arms-house', maxlength: 30, autocomplete: 'off', value: init.house, placeholder: opts.housePlaceholder });
  const emit = () => onChange({ arms, house: house.value });
  const set = (patch: Partial<Arms>) => { arms = fixTincture({ ...arms, ...patch }); draw(); emit(); };
  motto.addEventListener('input', () => { arms = { ...arms, motto: motto.value.slice(0, MOTTO_MAX) }; emit(); });
  house.addEventListener('input', emit);

  const select = <T extends string>(id: string, key: string, list: readonly T[], value: T, pick: (v: T) => void) =>
    h('label', { class: 'arms-pick' }, t(`arms.part.${id}`),
      (() => {
        const s = h('select', { 'data-arms': id, onchange: (e: Event) => pick((e.target as HTMLSelectElement).value as T) },
          ...list.map((v) => h('option', { value: v, selected: v === value }, t(`arms.${key}.${v}`))));
        return s;
      })());
  const swatches = (id: string, value: Tincture, ok: (x: Tincture) => boolean, pick: (x: Tincture) => void) =>
    h('div', { class: 'arms-pick' }, h('span', {}, t(`arms.part.${id}`)),
      h('div', { class: 'swatches', role: 'group', 'aria-label': t(`arms.part.${id}`) }, ...TINCTURES.map((x) => h('button', {
        type: 'button', class: 'swatch', 'data-tincture': x, title: t(`arms.tincture.${x}`), 'aria-label': t(`arms.tincture.${x}`),
        'aria-pressed': String(x === value), disabled: !ok(x), style: `background:${TINCTURE_COLOURS[x]}`, onclick: () => pick(x),
      }))));

  function draw() {
    preview.replaceChildren(armsSvg(arms, { size: 96, rank: opts.rank }));
    parts.replaceChildren(
      select('field', 'field', FIELDS, arms.field, (field) => set({ field })),
      swatches('first', arms.tinctures[0], () => true, (x) => set({ tinctures: [x, arms.tinctures[1]] })),
      ...(arms.field === 'plain' ? [] : [swatches('second', arms.tinctures[1], (x) => tinctureOk(arms, 'second', x), (x) => set({ tinctures: [arms.tinctures[0], x] }))]),
      select('ordinary', 'ordinary', ORDINARIES, arms.ordinary, (ordinary) => set({ ordinary })),
      ...(arms.ordinary === 'none' ? [] : [swatches('ordinaryTincture', arms.ordinaryTincture, (x) => tinctureOk(arms, 'ordinary', x), (x) => set({ ordinaryTincture: x }))]),
      select('charge', 'charge', CHARGES, arms.charge, (charge) => set({ charge })),
      ...(arms.charge === 'none' ? [] : [swatches('chargeTincture', arms.chargeTincture, (x) => tinctureOk(arms, 'charge', x), (x) => set({ chargeTincture: x }))]),
    );
  }
  draw();
  host.replaceChildren(h('div', { class: 'arms-editor' },
    h('div', { class: 'arms-side' }, preview,
      h('button', { type: 'button', class: 'btn ghost', 'data-arms-random': '', onclick: () => set({ ...randomArmsNow(), motto: arms.motto }) }, t('arms.random'))),
    h('div', { class: 'arms-main' }, parts,
      h('p', { class: 'note' }, t('arms.rule')),
      h('label', { for: 'arms-motto' }, t('arms.motto')), motto,
      h('label', { for: 'arms-house' }, t('arms.house')), house)));
}
