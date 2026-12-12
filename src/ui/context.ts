import type { Speed } from '../game/clock';
import type { Rng } from '../sim/rng';
import type { BuildingType, GameState } from '../sim/types';
import type { PanelApi } from './panel';

export interface UiContext {
  getState(): GameState;
  setSpeed(s: Speed): void;
  getSpeed(): Speed;
  startPlacement(type: BuildingType): void;
  cancelPlacement(): void;
  /** the village's own paths: lay one, or erase a rectangle of them (two taps) */
  startPathTool(mode: 'path' | 'erase' | 'clear'): void;
  saveNow(): boolean;
  /** the save slot being played (null: the browser keeps nothing) */
  slot: number | null;
  /** saves, then back to the home page (new game, another slot) */
  toHome(): void;
  /** Forces the view to resync after the player changed buildings or jobs. */
  onStateChanged(): void;
  storageAvailable: boolean;
  /** applies a choice of the pending event (the game owns the random generator) */
  chooseEvent(choiceId: string): void;
  /** closes the event's result and gives back the speed the player had */
  closeEvent(): void;
  /** reloads the last save (after the hamlet's end); false if there is none */
  reloadLastSave(): boolean;
  /** runs a game action that needs chance (help, marriage, raid) with the game's own random generator */
  withRng<T>(fn: (rng: Rng) => T): T;
  /** shows the kingdom map instead of the town, or the town again (from the rank of town) */
  toggleKingdom(): void;
  /** the achievements won (id -> date), whatever the game */
  achievements(): Record<string, string>;
  kingdomShown(): boolean;
  panel: PanelApi;
  toast(message: string): void;
  confirm(message: string, okLabel: string, danger?: boolean): Promise<boolean>;
}
