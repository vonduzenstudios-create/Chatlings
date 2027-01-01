import { RESIDENTS, type BrawlState, type ChatSource, type Models, type StreamSource, type StreamState, type StreamUi, type TickerLine } from '../shared';
import { Admin } from './admin/admin';
import { Director } from './camera/director';
import { openingCentre } from './camera/openings';
import { Ground } from './brawl/ground';
import { LocalFeed, type BrawlStatus, type TownFeed, type TownStatus } from './feed';
import { LateFeed } from './lateFeed';
import type { FightStatus } from './sea/fight';
import type { Moment } from './sim/sim';
import type { Scene } from './scene';
export { RemoteFeed } from './remoteFeed';
export type { Scene } from './scene';
import { Sim } from './sim/sim';
import { PLANS } from './sim/projects';
import { SITES, towerHeight } from './sim/sites';
import { theWorld } from './sim/world';
import { Stage } from './view/stage';
import { aboutWeather, dayTimeAt, findAge, seasonAt, weatherKindAt } from './sim/climate';
export { SEASONS, WEATHER_KINDS, type Season, type WeatherKind } from './sim/climate';

/** A town living inside this page. */
export class LocalTown {
  readonly sim: Sim;
  /** The town as it is shown. */
  readonly feed: LocalFeed | LateFeed;
  readonly admin: Admin;

  /** With a `delay`, it is shown that many real seconds late, as on the stream. */
  constructor(private chat: ChatSource, residents = RESIDENTS, delay = 0) {
    this.sim = new Sim({ seed: Date.now(), residents });
    this.feed = delay > 0 ? new LateFeed(this.sim, delay) : new LocalFeed(this.sim);
    this.admin = new Admin(this.sim);
  }

  /** Goes to a time with this season, weather and hour, for trying things out. The people don't notice. */
  visit(want: Parameters<typeof findAge>[0]) { this.sim.skipTo(findAge(want, this.sim.age)); }

  /** Move the town on by some seconds of game time, which take `real` ones. Returns the game time that passed on screen. */
  tick(dt: number, real = dt): number {
    for (const m of this.chat.drain()) this.sim.hear(m);
    this.sim.tick(dt);
    this.admin.step(dt);
    if (this.feed instanceof LateFeed) return this.feed.pass(real, dt);
    this.feed.sync();
    return dt;
  }
}

/** Films a town: draws it, directs both cameras, and tells the stream screen what to write. */
export class Show implements StreamSource {
  readonly director: Director;
  readonly stage: Stage;
  private latest: StreamState;
  /** The start time of the last event that got its fireworks. */
  private celebrated = 0;
  private moments: Moment[] = [];
  private shot = 0;
  private trees: Scene['trees'];
  private rehearsal: Iterator<void> | null;

  constructor(private feed: TownFeed, canvas: HTMLCanvasElement, models: Models) {
    // The town plan is always the same, so every page can draw it without being sent it.
    const world = theWorld();
    this.trees = world.trees;
    this.stage = new Stage(canvas, models, world);
    this.rehearsal = this.stage.rehearse();
    this.director = new Director(feed, world.blockers, new Ground(world), {
      trees: world.trees,
      placements: world.placements,
      glades: world.glades,
      landmarks: world.landmarks,
      sun: this.stage.sunDirection,
      lift: (id) => this.stage.liftOf(id, feed.time) + this.stage.tallerOf(id),
      streets: (seconds) => this.stage.streets(seconds),
    });
    this.latest = { time: 0, dayTime: 0, season: '', weather: '', main: NOTHING, alt: NOTHING, title: null, brawl: null, foe: null, ...feed.status() };
  }

  /** Move the cameras on by some real seconds, after the town has moved. `townDt` is game time. */
  update(dt: number, townDt: number) {
    const { feed, director, stage } = this;
    const moments = (this.moments = feed.takeMoments());
    const status = feed.status();
    for (const m of moments) {
      const p = feed.people[m.subjects[0]];
      if (m.kind === 'birth') stage.welcome(p.id, feed.time);
      if (m.kind === 'winner') stage.celebration.confetti(p, feed.time, 5, 260, 7);
      if (m.kind === 'winner' && (status.battle || status.game)) stage.celebration.fireworks(p, feed.time + 1, 8, 16);
    }
    const { event } = status;
    // The arena opens with beams of light instead, and a game in its own way.
    if (event && !status.battle && !status.game && event.startsAt <= feed.time && event.startsAt !== this.celebrated) {
      this.celebrated = event.startsAt;
      // Not for a page that opened in the middle of an event.
      if (feed.time - event.startsAt < 2) {
        const centre = openingCentre(event.places[0]);
        stage.celebration.fireworks(centre, feed.time, 7.5, 16);
        stage.celebration.confetti(centre, feed.time, 5, 900, 20);
      }
    }
    director.update(dt, moments, status);
    const { shot, kind, subjects } = { shot: director.shotNumber, ...director.showing('main') };
    if (shot !== this.shot && kind === 'loot') stage.reveal(subjects[0], feed.time);
    if (shot !== this.shot && kind === 'built' && status.project) {
      const { built } = status.project, { x, y, z, h } = SITES[PLANS[built - 1]?.id ?? 'skytower'], centre = { x, y, z };
      stage.celebration.fireworks({ x, z, y: y + (built > PLANS.length ? towerHeight(built - PLANS.length) : h) }, feed.time + 0.5, 8, 16);
      stage.celebration.confetti(centre, feed.time, 5, 600, 14);
    }
    this.shot = shot;
    stage.update(townDt, feed.time, feed.people, feed.others, status, [director.mainCamera.position, director.altCamera.position]);
    const age = feed.time - status.opened;
    this.latest = {
      time: feed.time, dayTime: dayTimeAt(age), season: capital(seasonAt(age)), weather: aboutWeather(stage.cleared ? 'clear' : weatherKindAt(age)).name,
      main: director.info('main', dt), alt: director.info('alt', dt),
      title: director.title(),
      upcoming: status.upcoming, live: status.live, entrants: status.entrants, pool: status.pool, results: status.results, arena: status.arena, board: status.board, brawl: director.brawl && brawlState(director.brawl, feed.time), foe: director.seaBattle && foeOf(director.seaBattle, status), population: status.population, project: status.project,
    };
  }

  /** When the ground of the town and the pictures of its trees are there. Should it take too long, the show begins without. */
  ready(): Promise<void> {
    return Promise.race([Promise.all([this.stage.groundReady({ x: 0, z: 0 }), this.stage.photograph()]).then(() => {}), new Promise<void>((done) => setTimeout(done, 10_000))]);
  }

  /** Call this after every frame: for some milliseconds it prepares things that will be needed later, until all of them are ready. */
  rehearse(ms: number) {
    const until = performance.now() + ms;
    while (this.rehearsal && performance.now() < until) if (this.rehearsal.next().done) this.rehearsal = null;
  }

  draw(ui: StreamUi) {
    this.stage.render([
      { element: ui.mainView, camera: this.director.mainCamera, clearing: this.director.clearing('main') },
      { element: ui.altView, camera: this.director.altCamera, clearing: this.director.clearing('alt') },
    ]);
  }

  /** What there is to hear now. Ask once, after every update. */
  scene(): Scene {
    const { feed, director, stage } = this;
    const { matrixWorld, position } = director.mainCamera;
    const { shot } = this.latest.main;
    return {
      time: feed.time, night: stage.night, climate: stage.climate, people: feed.people, status: feed.status(), moments: this.moments,
      eye: position, right: { x: matrixWorld.elements[0], z: matrixWorld.elements[2] },
      shot: { number: shot, ...director.showing('main') },
      clipOf: (id) => stage.clipOf(id), rockets: stage.celebration.takeRockets(), vehicles: stage.engines, animals: stage.animals, trees: this.trees,
    };
  }

  state() { return this.latest; }
  nextTickerLine(): TickerLine | null { return this.feed.nextTickerLine(); }
  onScreen() { return { main: this.director.onScreen('main'), alt: this.director.onScreen('alt') }; }
}

/** What the screen shows of a street fight. */
function brawlState({ id, phase, endsAt, about, fighters, winner, taken, mobs }: BrawlStatus, time: number): BrawlState {
  return { id, phase, left: endsAt === null ? null : Math.max(0, endsAt - time), about, fighters, winner, taken, mobs };
}

/** What the screen shows of a fight at sea: how much is left of the enemy, and under that how the crew is doing. */
function foeOf({ kind, name, strength, foes, crew, hull, packs, ship, result }: FightStatus, { sea }: TownStatus): NonNullable<StreamState['foe']> {
  const ours = sea.ships.find((s) => s.id === ship)?.name ?? 'The crew', what = kind === 'pirates' ? ['pirate', 'pirates'] : ['arm', 'arms'];
  const text = result === 'won' ? 'Beaten' : result === 'lost' ? 'Too strong' : `${foes.left} ${what[Number(foes.left !== 1)]} left`;
  const stake = packs ? `, ${packs} ${packs === 1 ? 'pack' : 'packs'} at stake` : '';
  return { name: capital(name), value: strength, text, way: { value: Math.min(hull ?? 1, crew.total ? crew.left / crew.total : 0), text: `${ours}: ${crew.left} of ${crew.total} standing${stake}` } };
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

const NOTHING = { shot: 0, place: '', caption: '', tags: [] };
