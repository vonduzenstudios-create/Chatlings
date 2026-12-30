import type * as THREE from 'three';
import type { Models } from '../../../shared';
import type { Person } from '../../feed';
import type { GameId, GameStatus } from '../../games/game';
import type { Audience } from '../audience';
import type { Celebration } from '../celebration';
import { prepareBeast } from '../../../models/beast/shape';
import { BeastView } from './beast';
import { BullsView } from './bulls';
import { ChairsView } from './chairs';
import { GauntletView } from './gauntlet';
import { CookoffView } from './cookoff';
import { hideView } from './hide';
import { IceView } from './ice';
import { PaintballView } from './paintball';
import { PullView } from './pull';
import { RaceView } from './race';
import { CheeseView } from './cheese';
import { TriathlonView } from './triathlon';
import { SkateView } from './skate';
import { TomatoView } from './tomato';
import { StatuesView } from './statues';

/** What a game puts into the world besides people: its scenery, its beast, its effects. */
export interface GameView {
  readonly object: THREE.Object3D;
  /** Once a frame. `game` is null whenever this game isn't being played, and then only what belongs to its place should be left. `night` is 1 in the dark. */
  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number): void;
  /** Before each camera is drawn, for models that need it. */
  prepare?(camera: THREE.PerspectiveCamera, pixels: number): void;
}

export const GAME_VIEWS: Partial<Record<GameId, (models: Models, celebration: Celebration, audience: Audience) => GameView>> = {
  beast: () => new BeastView(),
  bulls: (models, _celebration, audience) => new BullsView(models, audience),
  chairs: (models, celebration, audience) => new ChairsView(models, celebration, audience),
  gauntlet: (_models, celebration, audience) => new GauntletView(celebration, audience),
  cookoff: (models, _celebration, audience) => new CookoffView(models, audience),
  hide: hideView,
  ice: (_models, celebration, audience) => new IceView(celebration, audience),
  paintball: (_models, _celebration, audience) => new PaintballView(audience),
  cheese: (models, _celebration, audience) => new CheeseView(models, audience),
  skate: (models, celebration, audience) => new SkateView(models, celebration, audience),
  tomato: () => new TomatoView(),
  statues: (_models, _celebration, audience) => new StatuesView(audience),
  pull: (_models, _celebration, audience) => new PullView(audience),
  triathlon: (models, _celebration, audience) => new TriathlonView(models, audience),
  race: (_models, _celebration, audience) => new RaceView(audience),
};

/** Has a view for every game, and keeps it up to date. */
export class GameViews {
  private views = new Map<GameId, GameView>();

  constructor(private parent: THREE.Object3D, private models: Models, private celebration: Celebration, private audience: Audience) {}

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    if (game) this.make(game.id);
    for (const [id, view] of this.views) view.update(dt, time, game?.id === id ? game : null, people, night);
  }

  private make(id: GameId) {
    if (this.views.has(id)) return;
    const view = GAME_VIEWS[id]?.(this.models, this.celebration, this.audience);
    if (!view) return;
    this.views.set(id, view);
    this.parent.add(view.object);
  }

  /** Makes every view ahead of its first game, one at each step. */
  *rehearse() {
    for (const id of Object.keys(GAME_VIEWS) as GameId[]) {
      // The beast alone takes as long as many of the others together.
      if (id === 'beast') for (const lod of [1, 0] as const) yield* prepareBeast(lod);
      yield this.make(id);
    }
  }

  prepare(camera: THREE.PerspectiveCamera, pixels: number) { for (const view of this.views.values()) view.prepare?.(camera, pixels); }
}
