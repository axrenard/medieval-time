import type { Speed } from '../game/clock';
import type { BuildingType, GameState } from '../sim/types';
import type { PanelApi } from './panel';

export interface UiContext {
  getState(): GameState;
  setSpeed(s: Speed): void;
  getSpeed(): Speed;
  startPlacement(type: BuildingType): void;
  cancelPlacement(): void;
  saveNow(): boolean;
  newGame(): void;
  /** Forces the view to resync after the player changed buildings or jobs. */
  onStateChanged(): void;
  storageAvailable: boolean;
  panel: PanelApi;
  toast(message: string): void;
  confirm(message: string, okLabel: string, danger?: boolean): Promise<boolean>;
}
