// PixiJS without `new Function`: the page's security policy forbids running code made from text
import 'pixi.js/unsafe-eval';
import { startGame } from './game/game';
import { t } from './i18n/t';
import { watchInstall } from './ui/install';

watchInstall();

document.title = t('game.title');
startGame(document.getElementById('game')!, document.getElementById('ui')!).catch((e) => {
  // no WebGL, very old browser…: say so instead of a blank page
  console.error(e);
  document.getElementById('ui')!.innerHTML = '';
  const p = document.createElement('p');
  p.className = 'fatal';
  p.textContent = t('ui.fatal');
  document.getElementById('ui')!.append(p);
});
