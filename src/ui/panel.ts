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
  /** An event comes up: the open view is put aside (if any; the one put aside before stays)... */
  stash(): void;
  /** ...and comes back as it was once the event is over, so that the player does not lose the thread. */
  unstash(): void;
  /** True while the player is using the open view (pointer down, a field or list focused): a live view waits to redraw. */
  busy(): boolean;
}

/** One panel open at a time: on the side on computers, from the bottom on phones. */
export function createPanel(root: HTMLElement): PanelApi {
  const title = h('h2', { id: 'panel-title' });
  const body = h('div', { class: 'body' });
  const tabBar = h('nav', { class: 'tabs', role: 'tablist', hidden: true });
  const pages: { key: string; title: string; tabs: Tab[] }[] = [];
  const pageOf = (view: string | null) => pages.find((p) => p.tabs.some((x) => x.id === view));
  let id: string | null = null, text = '';
  let kept: { id: string; text: string; content: HTMLElement } | null = null;
  const close = () => { el.hidden = true; id = null; body.replaceChildren(); root.classList.remove('has-panel'); };
  const el = h('section', { class: 'panel frame', role: 'dialog', 'aria-labelledby': 'panel-title', hidden: true },
    h('header', {}, title, h('button', { class: 'close', 'aria-label': t('ui.close'), onclick: close }, icon('close'))), tabBar, body);
  root.append(el);
  // not under a dialog: its own Échap answers it
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && id && !root.querySelector('.modal')) { e.preventDefault(); close(); } });
  // a redraw between press and release would drop the click on a button that was replaced
  let pressed = false;
  el.addEventListener('pointerdown', () => { pressed = true; });
  for (const ev of ['pointerup', 'pointercancel'] as const) window.addEventListener(ev, () => { pressed = false; });
  const api: PanelApi = {
    open(newId, newText, content) {
      id = newId;
      text = newText;
      kept = null;
      const p = pageOf(newId);
      title.textContent = p ? p.title : text;
      tabBar.hidden = !p;
      if (p) tabBar.replaceChildren(...p.tabs.filter((x) => x.shown?.() ?? true).map((x) =>
        h('button', { class: 'tab', role: 'tab', 'data-tab': x.id, 'aria-selected': String(x.id === newId), onclick: () => { if (x.id !== id) x.open(); } }, x.label)));
      body.replaceChildren(content);
      el.hidden = false;
      root.classList.add('has-panel');
    },
    close,
    current: () => id,
    // buttons keep focus after a click, so only fields and lists count (redrawing would close a list or eat typing)
    busy: () => pressed || (['SELECT', 'INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName ?? '') && el.contains(document.activeElement)),
    definePage(key, pageTitle, tabs) { pages.push({ key, title: pageTitle, tabs }); },
    page: () => pageOf(id)?.key ?? id,
    stash() {
      if (id && body.firstElementChild instanceof HTMLElement) kept = { id, text, content: body.firstElementChild };
      close();
    },
    unstash() {
      const k = kept;
      if (k && !id) api.open(k.id, k.text, k.content);
      kept = null;
    },
  };
  return api;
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
