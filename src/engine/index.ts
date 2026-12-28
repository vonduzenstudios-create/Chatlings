import type { ChatSource, Models, StreamSource, StreamState, StreamUi, TickerLine, TownApi } from '../shared';
import { Director } from './camera/director';
import { LocalFeed, type TownFeed } from './feed';
import { Sim } from './sim/sim';
import { makeWorld } from './sim/world';
import { Stage } from './view/stage';
import { dayTimeAt } from './view/sky';

/** A town living inside this page. */
export class LocalTown {
  readonly sim = new Sim({ seed: Date.now() });
  readonly feed = new LocalFeed(this.sim);

  constructor(private chat: ChatSource) {}

  /** Move the town on by some seconds of game time. */
  tick(dt: number) {
    for (const m of this.chat.drain()) this.sim.hear(m);
    this.sim.tick(dt);
    this.feed.sync();
  }

  /** What the website may ask. `show` is the page that is filming the town, if there is one. */
  api(show?: Show): TownApi {
    return {
      profile: (id) => this.sim.profile(id),
      profileOfUser: (userId) => this.sim.profileOfUser(userId),
      equip: (id, slot, item) => this.sim.equip(id, slot, item),
      onScreen: () => show?.onScreen() ?? { main: [], alt: [] },
    };
  }
}

/** Films a town: draws it, directs both cameras, and tells the stream screen what to write. */
export class Show implements StreamSource {
  readonly director: Director;
  readonly stage: Stage;
  private latest: StreamState;

  constructor(private feed: TownFeed, canvas: HTMLCanvasElement, models: Models) {
    // The town plan is always the same, so every page can draw it without being sent it.
    const world = makeWorld();
    this.stage = new Stage(canvas, models, world);
    this.director = new Director(feed, world.blockers, {
      sun: this.stage.sunDirection,
      lift: (id) => this.stage.liftOf(id, feed.time),
    });
    this.latest = { time: 0, dayTime: 0, main: NOTHING, alt: NOTHING, ...feed.status() };
  }

  /** Move the cameras on by some real seconds, after the town has moved. `townDt` is game time. */
  update(dt: number, townDt: number) {
    const { feed, director, stage } = this;
    const moments = feed.takeMoments();
    for (const m of moments) if (m.kind === 'birth') stage.welcome(m.subjects[0], feed.time);
    const { upcoming, live, population, ...rest } = feed.status();
    director.update(dt, moments, { upcoming, live, population, ...rest });
    stage.update(townDt, feed.time, feed.people);
    this.latest = {
      time: feed.time, dayTime: dayTimeAt(feed.time),
      main: director.info('main', dt), alt: director.info('alt', dt),
      upcoming, live, population,
    };
  }

  draw(ui: StreamUi) {
    this.stage.render([
      { element: ui.mainView, camera: this.director.mainCamera },
      { element: ui.altView, camera: this.director.altCamera },
    ]);
  }

  state() { return this.latest; }
  nextTickerLine(): TickerLine | null { return this.feed.nextTickerLine(); }
  onScreen() { return { main: this.director.onScreen('main'), alt: this.director.onScreen('alt') }; }
}

const NOTHING = { shot: 0, place: '', caption: '', tags: [] };
