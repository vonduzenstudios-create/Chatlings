import type * as THREE from 'three';
import type { Models } from '../../../shared';
import type { Person } from '../../feed';
import type { GameId, GameStatus } from '../../games/game';
import type { Celebration } from '../celebration';
import { BeastView } from './beast';
import { ChairsView } from './chairs';
import { hideView } from './hide';
import { IceView } from './ice';
import { CheeseView } from './cheese';

/** What a game puts into the world besides people: its scenery, its beast, its effects. */
export interface GameView {
  readonly object: THREE.Object3D;
  /** Once a frame. `game` is null whenever this game isn't being played, and then nothing of it should be left standing. `night` is 1 in the dark. */
  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number): void;
  /** Before each camera is drawn, for models that need it. */
  prepare?(camera: THREE.PerspectiveCamera, pixels: number): void;
}

export const GAME_VIEWS: Partial<Record<GameId, (models: Models, celebration: Celebration) => GameView>> = {
  beast: () => new BeastView(),
  chairs: (models, celebration) => new ChairsView(models, celebration),
  hide: hideView,
  ice: (_models, celebration) => new IceView(celebration),
  cheese: (models) => new CheeseView(models),
};

/** Makes the view of a game the first time it is played, and keeps it up to date. */
export class GameViews {
  private views = new Map<GameId, GameView>();

  constructor(private parent: THREE.Object3D, private models: Models, private celebration: Celebration) {}

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    if (game && !this.views.has(game.id)) {
      const view = GAME_VIEWS[game.id]?.(this.models, this.celebration);
      if (view) {
        this.views.set(game.id, view);
        this.parent.add(view.object);
      }
    }
    for (const [id, view] of this.views) view.update(dt, time, game?.id === id ? game : null, people, night);
  }

  prepare(camera: THREE.PerspectiveCamera, pixels: number) { for (const view of this.views.values()) view.prepare?.(camera, pixels); }
}
