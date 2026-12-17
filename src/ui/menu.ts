import { t } from '../i18n/t';
import type { UiContext } from './context';
import { h } from './dom';
import { mountArmsEditor } from './arms';
import { cleanName } from './foundModal';
import { seedArms } from '../sim/state';

/** Turns the screen the other way: in full screen (a phone's browser locks it only there), or as it is when installed. */
async function turnScreen(): Promise<boolean> {
  const o = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> };
  if (!o?.lock) return false;
  const to = o.type.startsWith('portrait') ? 'landscape' : 'portrait';
  let entered = false;
  try {
    if (!matchMedia('(display-mode: standalone)').matches && !document.fullscreenElement && document.documentElement.requestFullscreen) { await document.documentElement.requestFullscreen(); entered = true; }
    await o.lock(to);
    return true;
  } catch {
    // refused: leave the full screen it was put in for nothing
    if (entered && document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    return false;
  }
}

const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

export function mountMenu(ctx: UiContext, openGuide: () => void, openAchievements: () => void, music: { playing(): boolean; toggle(): boolean }, grid: { shown(): boolean; toggle(): boolean }) {
  const musicLabel = () => t(music.playing() ? 'ui.music.stop' : 'ui.music.play');
  const gridLabel = () => t(grid.shown() ? 'ui.grid.hide' : 'ui.grid.show');
  const turn = async () => { if (await turnScreen()) ctx.panel.close(); else ctx.toast(t('ui.rotate.no')); };
  // the ambient music, cut or started again (Axel, 02/12)
  const musicBtn = h('button', { class: 'btn ghost', 'data-action': 'music', onclick: () => { music.toggle(); showMusic(); } });
  // shown again at each opening: the music may have failed to start since
  const showMusic = () => { musicBtn.setAttribute('aria-pressed', String(music.playing())); musicBtn.textContent = musicLabel(); };
  showMusic();
  // the house's arms, changed at any time: saved in the game as they change
  const openArms = () => {
    const s = ctx.getState(), host = h('div', { class: 'card' });
    mountArmsEditor(host, { arms: s.arms ?? seedArms(s.seed), house: s.house ?? s.hamletName }, (c) => {
      const g = ctx.getState();
      g.arms = c.arms;
      g.house = cleanName(c.house, g.hamletName);
      ctx.onStateChanged();
    }, { rank: s.rank });
    ctx.panel.open('arms', t('arms.title'), host);
  };
  // the village's name (the top bar has no room for it on a phone)
  const place = h('h3', { class: 'menu-place' });
  const body = h('div', { class: 'card' },
    place,
    h('p', { class: 'note' }, t('ui.menu.about')),
    h('p', { class: 'note' }, t('ui.music.credit')),
    ...(ctx.storageAvailable ? [] : [h('p', { class: 'note' }, t('ui.noStorage'))]),
    h('div', { class: 'actions' },
      h('button', { class: 'btn ghost', 'data-action': 'guide', onclick: openGuide }, t('guide.open')),
      h('button', { class: 'btn ghost', 'data-action': 'achievements', onclick: openAchievements }, t('ach.title')),
      h('button', { class: 'btn ghost', 'data-action': 'arms', onclick: openArms }, t('arms.open')),
      musicBtn,
      // a phone: turn the screen the other way (Axel, 02/12); where the phone will not, say how
      h('button', { class: 'btn ghost', 'data-action': 'rotate', hidden: !touch, onclick: () => void turn() }, t('ui.rotate')),
      // the tiles' grid, for whoever has trouble seeing them (Axel, 02/12)
      h('button', { class: 'btn ghost', 'data-action': 'grid', 'aria-pressed': String(grid.shown()), onclick: (e: Event) => { const b = e.currentTarget as HTMLElement; b.setAttribute('aria-pressed', String(grid.toggle())); b.textContent = gridLabel(); } }, gridLabel()),
      h('button', { class: 'btn', 'data-action': 'save', disabled: !ctx.storageAvailable, onclick: () => ctx.toast(ctx.saveNow() ? t('ui.saved') : t('ui.saveFailed')) }, ctx.slot ? t('ui.saveSlot', { n: ctx.slot }) : t('ui.save')),
      // with nothing kept in the browser, going home loses the game: say so first
      h('button', {
        class: 'btn ghost', 'data-action': 'home',
        onclick: async () => { if (ctx.storageAvailable || (await ctx.confirm(t('ui.newGameConfirm'), t('ui.home'), true))) { ctx.panel.close(); ctx.toHome(); } },
      }, t('ui.home'))));
  return {
    open: () => {
      const s = ctx.getState();
      showMusic();
      place.textContent = t(s.rank === 'hamlet' ? 'ui.place' : `ui.place.${s.rank}`, { name: s.hamletName });
      ctx.panel.open('menu', t('ui.menu'), body);
    },
  };
}
