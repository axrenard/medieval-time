import { HAMLET_NAMES, NAMES_F as ALL_F, NAMES_M as ALL_M, ALL_NOTABLES as NOTABLES } from '../content/names';

const taken = new Set(Object.values(NOTABLES).map((n) => n.name));
const NAMES_F = ALL_F.filter((n) => !taken.has(n));
const NAMES_M = ALL_M.filter((n) => !taken.has(n));
import { t } from '../i18n/t';
import type { FoundingOptions } from '../sim/state';
import { h } from './dom';
import { icon } from './icons';

const MAX_NAME = 30;
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

/** Keeps a typed name if it is usable (1 to 30 characters once trimmed), else the suggestion. */
export function cleanName(typed: string, fallback: string): string {
  const v = typed.trim().replace(/\s+/g, ' ');
  return v.length >= 1 && v.length <= MAX_NAME ? v : fallback;
}

/** The founding: the hamlet's name and its first chief, before the first day dawns. */
export function askFounding(root: HTMLElement): Promise<Required<FoundingOptions>> {
  return new Promise((resolve) => {
    let sex: 'f' | 'm' = Math.random() < 0.5 ? 'f' : 'm';
    let hamletSuggestion = pick(HAMLET_NAMES);
    let chiefSuggestion = pick(sex === 'f' ? NAMES_F : NAMES_M);
    const hamlet = h('input', { id: 'found-hamlet', type: 'text', maxlength: MAX_NAME, autocomplete: 'off', value: hamletSuggestion });
    const chief = h('input', { id: 'found-chief', type: 'text', maxlength: MAX_NAME, autocomplete: 'off', value: chiefSuggestion });
    const dice = (label: string, roll: () => void) => h('button', { type: 'button', class: 'btn ghost dice', 'aria-label': label, onclick: roll }, icon('dice'));
    const sexBtn = (v: 'f' | 'm') => h('button', {
      type: 'button', class: 'btn ghost', 'data-sex': v, 'aria-pressed': String(v === sex),
      onclick: () => {
        sex = v;
        form.querySelectorAll('[data-sex]').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-sex') === v)));
        chiefSuggestion = pick(v === 'f' ? NAMES_F : NAMES_M);
        chief.value = chiefSuggestion;
      },
    }, t(`found.sex.${v}`));
    const form = h('form', { class: 'frame found' },
      h('h2', { id: 'found-title' }, t('found.title')),
      h('p', { class: 'text' }, t('found.intro')),
      h('label', { for: 'found-hamlet' }, t('found.hamlet')),
      h('div', { class: 'row' }, hamlet, dice(t('found.reroll'), () => { hamletSuggestion = pick(HAMLET_NAMES); hamlet.value = hamletSuggestion; })),
      h('label', { for: 'found-chief' }, t('found.chief')),
      h('div', { class: 'row' }, chief, dice(t('found.reroll'), () => { chiefSuggestion = pick(sex === 'f' ? NAMES_F : NAMES_M); chief.value = chiefSuggestion; })),
      h('div', { class: 'row sex', role: 'group', 'aria-label': t('found.sex') }, sexBtn('f'), sexBtn('m')),
      h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn', 'data-action': 'found' }, t('found.go'))));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      modal.remove();
      resolve({ hamletName: cleanName(hamlet.value, hamletSuggestion), chiefName: cleanName(chief.value, chiefSuggestion), chiefSex: sex });
    });
    const modal = h('div', { class: 'modal event', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'found-title' }, form);
    root.append(modal);
    hamlet.focus();
  });
}
