import { startGame } from './game/game';
import { t } from './i18n/t';

document.title = t('game.title');
startGame(document.getElementById('game')!, document.getElementById('ui')!);
