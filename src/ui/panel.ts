import { t } from '../i18n/t';
import { h } from './dom';
import { icon } from './icons';

export interface PanelApi {
  open(id: string, title: string, body: HTMLElement): void;
  close(): void;
  current(): string | null;
}

/** One panel open at a time: on the side on computers, from the bottom on phones. */
export function createPanel(root: HTMLElement): PanelApi {
  const title = h('h2', { id: 'panel-title' });
  const body = h('div', { class: 'body' });
  let id: string | null = null;
  const close = () => { el.hidden = true; id = null; body.replaceChildren(); };
  const el = h('section', { class: 'panel frame', role: 'dialog', 'aria-labelledby': 'panel-title', hidden: true },
    h('header', {}, title, h('button', { class: 'close', 'aria-label': t('ui.close'), onclick: close }, icon('close'))), body);
  root.append(el);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && id) close(); });
  return {
    open(newId, text, content) {
      id = newId;
      title.textContent = text;
      body.replaceChildren(content);
      el.hidden = false;
    },
    close,
    current: () => id,
  };
}

export function confirmDialog(root: HTMLElement, message: string, okLabel: string, danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') done(false); };
    const done = (v: boolean) => { window.removeEventListener('keydown', onKey); modal.remove(); resolve(v); };
    window.addEventListener('keydown', onKey);
    const ok = h('button', { class: danger ? 'btn danger' : 'btn', onclick: () => done(true) }, okLabel);
    const modal = h('div', { class: 'modal', role: 'alertdialog', 'aria-modal': 'true' },
      h('div', { class: 'frame' }, h('p', {}, message),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', onclick: () => done(false) }, t('ui.cancel')), ok)));
    root.append(modal);
    ok.focus();
  });
}
