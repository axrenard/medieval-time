import { t } from '../i18n/t';
import { h } from './dom';
import { icon } from './icons';

/** A tab of a page: what it opens, and whether it shows now (a tab of the bourg is hidden before). */
export interface Tab { id: string; label: string; open: () => void; shown?: () => boolean }

export interface PanelApi {
  open(id: string, title: string, body: HTMLElement): void;
  close(): void;
  current(): string | null;
  /** A page made of tabs: each tab's view opens with the page's title and the row of tabs above it. */
  definePage(key: string, title: string, tabs: Tab[]): void;
  /** The page the open view belongs to (its own id when it has none). */
  page(): string | null;
}

/** One panel open at a time: on the side on computers, from the bottom on phones. */
export function createPanel(root: HTMLElement): PanelApi {
  const title = h('h2', { id: 'panel-title' });
  const body = h('div', { class: 'body' });
  const tabBar = h('nav', { class: 'tabs', role: 'tablist', hidden: true });
  const pages: { key: string; title: string; tabs: Tab[] }[] = [];
  const pageOf = (view: string | null) => pages.find((p) => p.tabs.some((x) => x.id === view));
  let id: string | null = null;
  const close = () => { el.hidden = true; id = null; body.replaceChildren(); };
  const el = h('section', { class: 'panel frame', role: 'dialog', 'aria-labelledby': 'panel-title', hidden: true },
    h('header', {}, title, h('button', { class: 'close', 'aria-label': t('ui.close'), onclick: close }, icon('close'))), tabBar, body);
  root.append(el);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && id) close(); });
  return {
    open(newId, text, content) {
      id = newId;
      const p = pageOf(newId);
      title.textContent = p ? p.title : text;
      tabBar.hidden = !p;
      if (p) tabBar.replaceChildren(...p.tabs.filter((x) => x.shown?.() ?? true).map((x) =>
        h('button', { class: 'tab', role: 'tab', 'data-tab': x.id, 'aria-selected': String(x.id === newId), onclick: () => { if (x.id !== id) x.open(); } }, x.label)));
      body.replaceChildren(content);
      el.hidden = false;
    },
    close,
    current: () => id,
    definePage(key, text, tabs) { pages.push({ key, title: text, tabs }); },
    page: () => pageOf(id)?.key ?? id,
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
