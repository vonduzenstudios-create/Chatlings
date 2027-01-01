import type { Scene } from '../engine';
import { HALF, trackAt } from '../engine/run/track';
import type { Person } from '../engine/feed';
import { airshipAt } from '../engine/arena/airship';
import { groundsAt } from '../engine/arena/venues';
import { circleAt } from '../engine/arena/storm';
import { DECK } from '../engine/fair/rides';
import { isHurt, isMove, type MoveId, MOVES } from '../engine/fight/moves';
import { deckAt } from '../engine/games/triathlon/course';
import { FARHAVEN, JETTY, onFarhaven, OVERSEAS, QUAY } from '../engine/sea/charts';
import { carAt, TRAIN_CARS, trainAt, TRAINS } from '../engine/sim/transit';
import { CROWN } from '../engine/sim/crown';
import { sheet } from '../engine/sim/atlas';
import { offCoast, sandAt } from '../engine/sim/coast';
import { PLOTS } from '../engine/sim/plots';
import { ORB, type Bout } from '../engine/taming/summons';
import { CREAKS } from '../engine/sim/woodland';
import { landAt } from '../engine/explore/continents';
import { REACH } from '../engine/sim/coast';
import { inSquare, onPlatform, onStreet, PIER, SHORE_Z } from '../engine/sim/world';
import type { Clip, ItemId, MobKind, Vec3 } from '../shared';
import { ScrapyardSounds } from './scrapyard';
import { toBuffer, type Desk } from './desk';
import { ONE_SHOTS, type LoopName, type OneShot } from './effects/library';
import type { Order, Words } from './effects/orders';
import type { Mood } from './effects/voices';
import { Workshop } from './workshop';

/** What the main camera can hear: the sea, the train, footsteps, people talking. Everything fades with distance. */

/** People further from the camera than this make no sound of their own. */
const EARSHOT = 24;
/** Only this many people are listened to at once, nearest first. */
const HEARD = 7;
/** A sound that wasn't ready in time is still played if it comes this many seconds late at most. */
const TOO_LATE = 0.25;
/** No more than this many short sounds at a time. */
const MOST = 26;

/** When in each clip something can be heard, in seconds from its start. The times come from src/models/people/clips.ts. */
type Cue = 'step' | 'jab' | 'cross' | 'kick' | 'swing' | 'loose' | 'cast' | 'throw' | 'nibble' | 'talk' | 'argue' | 'hey' | 'hooray' | 'hammer' | 'anvil' | 'quench' | 'pick' | 'axe' | 'ladle' | 'knife' | 'slurp' | 'spoon' | 'number' | 'teeth' | 'paddle' | 'plop' | 'tumble' | 'tiptoe' | 'box' | 'rummage' | 'shout' | 'sob' | 'snore';
/** A blow is heard a moment before it lands. The quick parts of one are lighter. */
function blowCues() {
  return Object.fromEntries(Object.entries(MOVES).map(([clip, m]) => [clip, { every: m.takes, at: m.lands.map((at) => [at - 0.05, m.with === 'fist' ? (at < 0.35 || m.lands.length > 2 ? 'jab' : 'cross') : 'kick'] as [number, Cue]) }])) as Record<MoveId, { every: number; at: [number, Cue][] }>;
}

export const CUES: Partial<Record<Clip, { every: number; at: [number, Cue][] }>> = {
  walk: { every: 0.655, at: [[0, 'step'], [0.3275, 'step']] },
  run: { every: 0.6, at: [[0, 'step'], [0.3, 'step']] },
  haul: { every: 0.8, at: [[0, 'step'], [0.4, 'step']] },
  carry: { every: 1, at: [[0, 'step'], [0.5, 'step']] },
  bear: { every: 0.655, at: [[0, 'step'], [0.3275, 'step']] },
  'bear-run': { every: 0.6, at: [[0, 'step'], [0.3, 'step']] },
  ...blowCues(),
  swing: { every: 1.15, at: [[0.42, 'swing']] },
  shoot: { every: 1.7, at: [[1.05, 'loose']] },
  cast: { every: 1.5, at: [[0.72, 'cast']] },
  throw: { every: 1.2, at: [[0.5, 'throw']] },
  lob: { every: 0.95, at: [[0.4, 'throw']] },
  scrub: { every: 1.2, at: [[0.1, 'paddle'], [0.7, 'paddle']] },
  panic: { every: 0.5, at: [[0, 'step'], [0.25, 'step']] },
  fish: { every: 8, at: [[4.9, 'nibble']] },
  talk: { every: 4, at: [[0.15, 'talk']] },
  argue: { every: 2.6, at: [[0.05, 'argue'], [1.35, 'argue']] },
  wave: { every: 1.8, at: [[0.2, 'hey']] },
  cheer: { every: 1.1, at: [[0.2, 'hooray']] },
  hammer: { every: 1.1, at: [[0.6, 'hammer']] },
  forge: { every: 1.1, at: [[0.68, 'anvil']] },
  quench: { every: 3.2, at: [[0.8, 'quench']] },
  chop: { every: 1.5, at: [[0.96, 'axe']] },
  cook: { every: 2.4, at: [[0.6, 'ladle'], [1.5, 'knife']] },
  eat: { every: 3, at: [[0.95, 'slurp'], [1.85, 'spoon']] },
  mine: { every: 1.4, at: [[0.868, 'pick']] },
  count: { every: 1, at: [[0.02, 'number']] },
  strut: { every: 0.72, at: [[0, 'step'], [0.36, 'step']] },
  plop: { every: 0.6, at: [[0.29, 'plop']] },
  swim: { every: 1, at: [[0.1, 'paddle'], [0.6, 'paddle']] },
  crawl: { every: 1.05, at: [[0.1, 'paddle'], [0.62, 'paddle']] },
  shiver: { every: 1.2, at: [[0.1, 'teeth']] },
  tumble: { every: 0.7, at: [[0.2, 'tumble']] },
  sneak: { every: 1.1, at: [[0, 'tiptoe'], [0.55, 'tiptoe']] },
  shuffle: { every: 0.4, at: [[0, 'box']] },
  load: { every: 5, at: [[1.9, 'rummage'], [3.6, 'rummage']] },
  'egg-on': { every: 1.5, at: [[0.3, 'shout'], [1.05, 'shout']] },
  sob: { every: 3.6, at: [[1.85, 'sob']] },
  sleep: { every: 4, at: [[0.4, 'snore']] },
  'out-cold': { every: 4, at: [[0.4, 'snore']] },
};

const CALLS: Record<Scene['animals'][number]['kind'], OneShot> = { dog: 'bark', cat: 'meow', chicken: 'cluck', chick: 'peep', duck: 'quack', duckling: 'peep', pigeon: 'coo', gull: 'gull', bull: 'moo', cow: 'moo', sheep: 'baa',
  sproutle: 'sprout', capling: 'pop', thornbuck: 'bellow', flurrit: 'rabbit', shiveryak: 'lowing', grizzicle: 'cub', auroryx: 'whinny', cinderpug: 'cinder', kindlehen: 'cluck', smeltusk: 'oink',
  toastwyrm: 'dragon', croakle: 'croak', mudgeon: 'grumble', murkmaw: 'snap', pricklet: 'giggle', scootrich: 'honk', sphinxlet: 'riddle', shardle: 'hum', boltbeard: 'zap', prismowl: 'hoot',
};

/** Seconds from when a tree begins to topple. */
const FALL: [number, 'creak' | 'shout' | 'fall'][] = [[-CREAKS, 'creak'], [-1.5, 'shout'], [0, 'fall']];

const WALLOP = sheet('wallop');
const HEARTH = { x: PLOTS.forge.x - 1.5, y: PLOTS.forge.y + 1.2, z: PLOTS.forge.z - 7 };

/** Where the tunnel goes into the mountain. */
const TUNNEL = { x: PLOTS.mine.x, y: PLOTS.mine.y + 1, z: PLOTS.mine.z - 7 };
/** On the beach, where people without a home spend the night. */
const CAMPFIRE = { x: -13, y: 0.5, z: 49.4 };

/** How many crickets there are. */
const CRICKETS: Record<Scene['climate']['season'], number> = { spring: 0.6, summer: 1, fall: 0.5, winter: 0 };

interface Running { gain: GainNode; pan: StereoPannerNode; source: AudioBufferSourceNode; level: number }

/** A sound's place, as heard from the camera. */
interface Heard { level: number; pan: number; distance: number }

export class TownSounds {
  private loops = new Map<LoopName, Running | 'coming'>();
  private shots = new Map<string, AudioBuffer>();
  private kept = new Map<string, AudioBuffer>();
  /** Sounds that are being made. */
  private coming = new Map<string, Promise<AudioBuffer>>();
  private playing = 0;
  private bodies = new Map<number, { clip: Clip; time: number }>();
  /** Things that must not come too often: when each may next happen, in seconds of `now`. */
  private rests = new Map<string, number>();
  private now = 0;
  private trainComes: boolean[] = [];
  private trainStood: boolean[] = [];
  /** When each mob that is out was heard coming out of its orb. */
  private orbs = new Map<number, number>();
  private landing = new Map<number, number>();
  /** Crates with something in them. */
  private full = new Set<number>();

  /** The trees that are down, and how much of their fall has been heard. */
  private falls = new Map<number, { at: number; heard: number }>();
  /** People in the water, and until when. Whoever swims on hasn't fallen in again. */
  private wet = new Map<number, number>();
  private scrapyard = new ScrapyardSounds(this);

  /** `tiptoe` is told of every quiet step that the main camera follows. */
  constructor(private desk: Desk, private tiptoe: () => void = () => {}, private random: () => number = Math.random, private workshop = new Workshop()) {}

  stop() { this.workshop.stop(); }

  update(scene: Scene, dt: number) {
    this.now += dt;
    this.surroundings(scene);
    this.lightning(scene);
    this.nowAndThen(scene);
    this.people(scene);
    this.scrapyard.update(scene);
    this.trees(scene);
  }

  // --- Playing sounds -----------------------------------------------------

  heard(scene: Scene, at: Vec3, reference: number): Heard {
    const { eye, right } = scene;
    const dx = at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z;
    const distance = Math.hypot(dx, dy, dz);
    return { distance, level: 1 / (1 + (distance / reference) ** 2), pan: Math.max(-1, Math.min(1, (dx * right.x + dz * right.z) / Math.max(4, distance))) * 0.75 };
  }

  private emit(buffer: AudioBuffer, level: number, pan: number, o: { rate?: number; far?: number; wait?: number; loud?: boolean } = {}) {
    if (level < 0.004 || (this.playing >= MOST && !o.loud)) return;
    const { ctx } = this.desk;
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: o.rate ?? 1 });
    const gain = new GainNode(ctx, { gain: level }), side = new StereoPannerNode(ctx, { pan }), echo = new GainNode(ctx, { gain: 0.12 + (o.far ?? 0) * 0.5 });
    source.connect(gain).connect(side).connect(this.desk.into(o.loud ? 'moments' : 'town'));
    side.connect(echo).connect(this.desk.townEcho);
    this.playing++;
    source.onended = () => {
      this.playing--;
      side.disconnect();
      echo.disconnect();
    };
    source.start(ctx.currentTime + (o.wait ?? 0));
  }

  /** Has a sound made and keeps it on the given shelf. `soon` puts it before everything that isn't needed yet. */
  private fetch(shelf: Map<string, AudioBuffer>, key: string, order: Order, soon = true): Promise<AudioBuffer> {
    let coming = this.coming.get(key);
    if (!coming) {
      coming = this.workshop.make(order, soon).then((sound) => {
        const buffer = toBuffer(sound);
        shelf.set(key, buffer);
        this.coming.delete(key);
        return buffer;
      });
      this.coming.set(key, coming);
    }
    return coming;
  }

  /** Plays a sound from the shelf, or has it made first. */
  private playFrom(shelf: Map<string, AudioBuffer>, key: string, order: Order, level: number, pan: number, o: Parameters<TownSounds['emit']>[3] = {}) {
    const buffer = shelf.get(key);
    if (buffer) return this.emit(buffer, level, pan, o);
    const { ctx } = this.desk, asked = ctx.currentTime;
    void this.fetch(shelf, key, order).then((made) => {
      const wait = (o.wait ?? 0) - (ctx.currentTime - asked);
      if (wait > -TOO_LATE) this.emit(made, level, pan, { ...o, wait: Math.max(0, wait) });
    });
  }

  private shot(name: OneShot, level: number, pan: number, o: Parameters<TownSounds['emit']>[3]) {
    const version = Math.floor(this.random() * ONE_SHOTS[name].versions);
    this.playFrom(this.shots, `${name}${version}`, { kind: 'shot', name, version }, level, pan, o);
  }

  /** Play something at a place in the world. */
  at(scene: Scene, name: OneShot, place: Vec3, level: number, reference = 9, wait = 0, vary = 0.12) {
    const h = this.heard(scene, place, reference);
    if (h.level * level > 0.004) this.shot(name, h.level * level, h.pan, { rate: 1 + (this.random() - 0.5) * vary, far: 1 - h.level, wait });
  }

  /** Play something for the whole audience, wherever the camera is. */
  announce(name: OneShot, level: number, wait = 0) { this.shot(name, level, 0, { wait, loud: true }); }

  /** Has every short sound made ahead of time, beginning with those named. */
  async rehearse(first: OneShot[]) {
    const names = new Set([...first, ...(Object.keys(ONE_SHOTS) as OneShot[])]);
    for (const name of names) for (let version = 0; version < ONE_SHOTS[name].versions; version++) {
      const key = `${name}${version}`;
      if (!this.shots.has(key)) await this.fetch(this.shots, key, { kind: 'shot', name, version }, false);
    }
  }

  rested(what: string, seconds: number): boolean {
    if ((this.rests.get(what) ?? 0) > this.now) return false;
    this.rests.set(what, this.now + seconds);
    return true;
  }

  // --- Things that go on --------------------------------------------------

  loop(name: LoopName, level: number, pan = 0, rate = 1) {
    let l = this.loops.get(name);
    if (!l) {
      if (level < 0.004) return;
      this.loops.set(name, 'coming');
      void this.workshop.make({ kind: 'loop', name }, true).then((sound) => {
        const { ctx } = this.desk;
        const source = new AudioBufferSourceNode(ctx, { buffer: toBuffer(sound), loop: true });
        const gain = new GainNode(ctx, { gain: 0 }), side = new StereoPannerNode(ctx);
        source.connect(gain).connect(side).connect(this.desk.into('town'));
        source.start(0, this.random() * source.buffer!.duration);
        this.loops.set(name, { source, gain, pan: side, level: 0 });
      });
      return;
    }
    if (l === 'coming') return;
    const { currentTime } = this.desk.ctx;
    // Follow the camera smoothly, but quickly enough to match a cut.
    if (Math.abs(level - l.level) > 0.002 || (level === 0 && l.level > 0)) {
      l.gain.gain.setTargetAtTime(level, currentTime, 0.16);
      l.level = level;
    }
    l.pan.pan.setTargetAtTime(pan, currentTime, 0.1);
    l.source.playbackRate.setTargetAtTime(rate, currentTime, 0.1);
  }

  private surroundings(scene: Scene) {
    const { eye, night, status, time, people, climate } = scene;
    const { battle } = status;
    const island = groundsAt(eye.x, eye.z, 90), onIsland = island !== null && eye.z > 150;
    const up = Math.max(0, eye.y);
    const off = landAt(eye.x, eye.z)?.off(eye.x, eye.z) ?? offCoast(eye.x, eye.z), toWater = off > -REACH ? Math.max(0, 3 - off) : Math.min(Math.max(REACH, SHORE_Z + 3 - eye.z), 999);
    const inland = onIsland ? Math.max(0, island.r - Math.hypot(eye.x - island.x, eye.z - island.z)) : toWater;
    const near = 1 / (1 + (Math.hypot(inland, up * 0.8) / 17) ** 2);
    this.loop('shore', 0.3 * near);
    this.loop('sea', 0.03 + 0.13 / (1 + (Math.hypot(inland, up) / 60) ** 2));
    const high = Math.min(1, Math.max(0, (up - 14) / 45));
    const { rain, wind } = climate;
    this.loop('breeze', 0.05 + 0.07 * high + (onIsland ? 0.08 : 0) + 0.12 * wind);
    this.loop('highWind', 0.2 * high + (onIsland && battle ? 0.05 : 0) + 0.12 * wind ** 2);
    const { forest } = PLOTS, toTrees = Math.hypot(Math.max(0, Math.abs(eye.x - forest.x) - forest.w / 2), Math.max(0, Math.abs(eye.z - forest.z) - forest.d / 2));
    this.loop('leaves', (0.07 + 0.2 * wind) / (1 + (Math.hypot(toTrees, Math.max(0, up - 8)) / 22) ** 2));
    this.loop('howl', 0.1 * Math.max(0, wind - 0.45) / 0.55);
    // From high up the drops can't be told apart, but it still pours.
    this.loop('rain', 0.19 * Math.sqrt(rain) * (1 - 0.6 * high));
    this.loop('downpour', 0.15 * rain ** 2);
    this.loop('crickets', onIsland ? 0 : (CRICKETS[climate.season] * 0.16 * night * (1 - near) * (1 - Math.min(1, rain * 2))) / (1 + (up / 24) ** 2));

    let crowd = 0;
    if (!onIsland) for (const p of people) if (p.visible) crowd += 1 / (1 + (Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) / 11) ** 3);
    // While the scarecrow looks, nobody makes a sound.
    const hush = scene.status.game?.id === 'statues' && scene.status.game.part === 'look';
    this.loop('murmur', hush ? 0 : 0.3 * Math.min(1, Math.sqrt(crowd / 14)));

    this.loop('campfire', night > 0.3 ? 0.3 * this.heard(scene, CAMPFIRE, 6).level : 0);

    let stove = 0;
    for (const p of people) {
      const { level, distance } = this.heard(scene, p, 6);
      if (distance < EARSHOT && level > stove && scene.clipOf(p.id)?.clip === 'cook') stove = level;
    }
    this.loop('stove', 0.2 * stove);

    this.loop('hearth', 0.26 * this.heard(scene, HEARTH, 8).level);

    let ring: Heard = { level: 0, pan: 0, distance: Infinity };
    for (const b of status.brawls) {
      const h = this.heard(scene, b, 13);
      // Nobody has much to say until it begins, or once it is over.
      h.level *= Math.min(1, Math.sqrt(b.watching / 14)) * (b.phase === 'fight' ? 1 : 0.35);
      if (h.level > ring.level) ring = h;
    }
    this.loop('ringside', 0.26 * ring.level, ring.pan);

    const storm = battle?.phase === 'fight' ? battle.storm : null;
    let wall = 0;
    if (storm) {
      const c = circleAt(storm, time);
      wall = (time > storm.closesAt ? 0.24 : 0.12) + 0.4 / (1 + (Math.abs(Math.hypot(eye.x - c.x, eye.z - c.z) - c.r) / 9) ** 2);
    }
    this.loop('storm', wall);

    // Two large, slow propellers.
    const ship = this.heard(scene, airshipAt(status.airship, time), 24);
    this.loop('airship', 0.36 * ship.level, ship.pan, time < status.airship.until ? 1.15 : 0.8);
    let floating = 0;
    if (battle || onIsland) for (const p of people) if (p.pose === 'float' && p.visible) floating = Math.max(floating, 0.34 * this.heard(scene, p, 14).level);
    this.loop('beam', floating);
    this.traffic(scene);
  }

  /** The flash comes first. */
  private lightning({ climate, time }: Scene) {
    for (const strike of climate.lightning) this.shot('thunder', 0.35 + this.random() * 0.25, (this.random() - 0.5) * 1.2, { far: 0.6, rate: 0.85 + this.random() * 0.3, wait: Math.max(0, strike - time) + 0.7 + this.random() * 1.6 });
  }

  private traffic(scene: Scene) {
    const { time, vehicles } = scene;
    // Of both trains, the car that is closest to the camera.
    let near: Heard = { level: 0, pan: 0, distance: Infinity }, rolls = 0;
    for (let i = 0; i < TRAINS; i++) {
      const t = trainAt(time, i);
      for (let car = 0; car < TRAIN_CARS; car++) {
        const h = this.heard(scene, carAt(t.s, car), 13);
        if (h.distance < near.distance) [near, rolls] = [h, t.speed];
      }
      const engine = { ...carAt(t.s, 0) }, was = this.trainStood[i];
      engine.y += 3;
      // Coming round the last bend, standing, and off again.
      if (!t.at && t.left < 9 && !this.trainComes[i]) this.at(scene, 'trainWhistle', engine, 0.4, 34);
      if (t.at && !was) this.at(scene, 'hiss', engine, 0.4, 15);
      if (!t.at && was) this.at(scene, 'trainWhistle', engine, 0.22, 17);
      this.trainComes[i] = !t.at && t.left < 9;
      this.trainStood[i] = t.at !== null;
    }
    this.loop('train', 0.55 * near.level * Math.min(1, rolls / 3), near.pan, Math.min(1.7, 0.45 + rolls / 16));

    for (const kind of ['bus', 'car'] as const) {
      let best: Heard = { level: 0, pan: 0, distance: Infinity }, rate = 1;
      for (const v of vehicles) {
        if (v.kind !== kind) continue;
        const heard = this.heard(scene, { x: v.x, y: 0.5, z: v.z }, 7);
        if (heard.level <= best.level) continue;
        best = heard;
        rate = 0.75 + v.speed / 11;
      }
      this.loop(kind, (kind === 'bus' ? 0.3 : 0.17) * best.level, best.pan, rate);
    }
  }

  // --- Things that happen now and then -------------------------------------

  private nowAndThen(scene: Scene) {
    const { eye, night, status, climate } = scene;
    const { battle } = status;
    const low = 1 / (1 + (Math.max(0, eye.y) / 40) ** 2);
    const quietly = (name: OneShot, level: number) => this.shot(name, level * (0.5 + this.random() * 0.5), (this.random() - 0.5) * 1.6, { far: 0.7, rate: 0.92 + this.random() * 0.16 });
    const seldom = (what: string, from: number, to: number) => {
      // The first one waits its turn as well.
      if (!this.rests.has(what)) this.rests.set(what, this.now + this.random() * to);
      return this.rested(what, from + this.random() * (to - from));
    };
    if (battle && battle.phase !== 'entries') {
      if (battle.phase === 'fight' && seldom('thunder', 14, 34)) quietly('thunder', 0.4);
      return;
    }
    // Birds sit out the rain, and few of them stay for the winter.
    const dry = 1 - Math.min(1, climate.rain * 2), few = climate.season === 'winter' ? 5 : 1;
    if (night < 0.4 && dry > 0.3 && seldom('bird', 2.5 * few, 9 * few)) quietly('bird', 0.13 * low * (eye.z > SHORE_Z ? 0.3 : 1));
    if (night < 0.7 && seldom('gull', 9, 28)) quietly('gull', 0.05 + 0.13 / (1 + (Math.max(0, SHORE_Z - eye.z) / 25) ** 2));
    if (night > 0.7 && seldom('owl', 25, 70)) quietly('owl', 0.12 * low);
    if (night > 0.7 && climate.season !== 'winter' && seldom('frog', 12, 40)) quietly('frog', 0.07 * low);
    if (Math.hypot(eye.x - TUNNEL.x, eye.z - TUNNEL.z) < 45) {
      if (seldom('drip', 1, 5)) this.at(scene, 'drip', TUNNEL, 0.16, 12);
      if (seldom('cart', 14, 40)) this.at(scene, 'cart', TUNNEL, 0.2, 12);
    }
    if (seldom('animal', 4, 12)) {
      const close = scene.animals.filter((a) => a.clip !== 'sleep' && Math.hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z) < EARSHOT);
      const one = close[Math.floor(this.random() * close.length)];
      // The same cat needn't say everything twice.
      if (one && this.rested(`call ${one.kind}`, 15)) this.at(scene, CALLS[one.kind], one, 0.24, 9);
    }
    if (seldom('ship', 240, 600)) quietly('shipHorn', 0.07);
  }

  // --- People -------------------------------------------------------------

  private people(scene: Scene) {
    const { eye, shot, status } = scene;
    const near: { p: Person; d: number }[] = [];
    for (const p of scene.people) {
      if (!p.visible) continue;
      const d = Math.hypot(p.x - eye.x, p.y + 1 - eye.y, p.z - eye.z) - (shot.subjects.includes(p.id) ? 10 : 0);
      if (d < EARSHOT) near.push({ p, d });
    }
    near.sort((a, b) => a.d - b.d);
    const listening = new Map<number, { clip: Clip; time: number }>();
    for (const { p } of near.slice(0, HEARD)) {
      if (p.pose === 'sit' && /\beating\b/.test(p.doing) && this.rested('table', 1.2 + this.random() * 3)) this.at(scene, /soup|curry/.test(p.doing) && this.random() < 0.6 ? 'slurp' : 'cutlery', { x: p.x, y: p.y + 1.1, z: p.z }, 0.11, 6);
      const body = scene.clipOf(p.id);
      if (!body) continue;
      listening.set(p.id, { ...body });
      const before = this.bodies.get(p.id);
      if (!before) continue;
      const changed = before.clip !== body.clip;
      if (changed) this.turnTo(scene, p, body.clip);
      const cues = CUES[body.clip];
      if (!cues) continue;
      // A clip that has just begun may have begun anywhere, so only count from its start if it is there.
      const from = changed ? (body.time < 0.1 ? -1e-6 : body.time) : before.time;
      for (const [at, cue] of cues.at) if (Math.floor((body.time - at) / cues.every) > Math.floor((from - at) / cues.every)) this.cue(scene, p, cue, near.length);
    }
    this.bodies = listening;
    if (status.battle) this.crates(scene);
    this.mobs(scene, near.map(({ p }) => p));
  }

  /** Orbs that open, animals that say what they think of it, and what they run into. */
  private mobs(scene: Scene, near: readonly Person[]) {
    const { time } = scene;
    for (const p of near) {
      const s = p.summon;
      if (!s || s.caught) continue;
      const since = this.orbs.get(p.id), opens = s.at + ORB.opens, at = { x: p.x + Math.sin(p.yaw), y: p.y + 0.4, z: p.z + Math.cos(p.yaw) };
      if (since !== undefined && since < opens && time >= opens && this.rested('orb', 0.25)) {
        this.at(scene, 'orb', at, s.charge || s.bout ? 0.4 : 0.26, 9);
        if (s.charge || s.bout || this.random() < 0.6) this.at(scene, CALLS[s.mob.kind], at, 0.32, 10, 0.3);
      }
      if (s.charge && since !== undefined && since < s.charge.lands && time >= s.charge.lands) this.at(scene, 'kick', s.charge, 0.42, 11);
      if (s.bout && since !== undefined) this.bout(scene, s.mob.kind, s.bout, since);
    }
    this.orbs = new Map(near.filter((p) => p.summon).map((p) => [p.id, time]));
  }

  /** A mob in a battle with another one: it calls out as it goes, and then there is a thud, or none. */
  private bout(scene: Scene, kind: MobKind, { act, foe, foeKind, ...at }: Bout, since: number) {
    const { time } = scene, now = (t: number) => since < t && time >= t, there = { ...foe, y: at.y + 0.4 };
    if (act.kind === 'strike') {
      if (now(act.at + 0.15)) this.at(scene, act.hard ? CALLS[kind] : 'swish', at, act.hard ? 0.4 : 0.24, 10);
      if (act.style === 'throw' && now((act.at + act.lands) / 2)) this.at(scene, 'swish', at, 0.34, 10);
      if (now(act.lands) && act.hits) {
        this.at(scene, act.hard ? 'kick' : 'punch', there, act.hard ? 0.5 : 0.4, 11);
        if (this.random() < 0.6) this.at(scene, CALLS[foeKind], there, 0.3, 10, 0.12);
      }
    }
    if (act.kind === 'dodge' && now(act.at)) this.at(scene, 'swish', at, 0.26, 10);
    if (act.kind === 'faint' && now(act.at + 0.5)) this.at(scene, 'land', at, 0.5, 11);
    if (act.kind === 'won' && now(act.at)) this.at(scene, CALLS[kind], at, 0.42, 11);
  }

  /** Something short that a body does once. */
  private turnTo(scene: Scene, p: Person, clip: Clip) {
    const head = { x: p.x, y: p.y + 1.3, z: p.z };
    if (clip === 'block' && this.rested('block', 0.2)) this.at(scene, 'post', head, 0.22, 8);
    if (clip === 'duck' || clip === 'sway') this.at(scene, 'swish', head, 0.16, 8);
    if (isHurt(clip)) {
      // Whoever is closest and in the middle of a blow is to blame.
      let by: Person | null = null, reach = 3;
      for (const q of scene.people) {
        if (q === p || (q.pose !== 'swing' && !isMove(q.pose))) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < reach) [by, reach] = [q, d];
      }
      const weapon = by?.pose === 'swing' ? by.gear.held : null;
      // A street fight in close-up is all about the blows.
      const starring = scene.shot.kind.startsWith('brawl') && scene.shot.subjects.includes(p.id);
      // Nobody near: it came through the air.
      const sound = !by && isHurt(p.pose) ? 'arrowHit' : weapon ? soundOf(weapon) : by?.pose === 'slaps' ? 'slap' : by && isMove(by.pose) && MOVES[by.pose].with !== 'fist' ? 'kick' : 'punch';
      // The splat of a tomato, or whatever else it was, is heard anyway: see tomato.ts.
      if (by || !p.stain) this.at(scene, sound, head, starring ? 0.5 : 0.42, 10);
      if (this.random() < 0.5) this.say(scene, p, 'ouch', 0.4);
    }
    if (clip === 'knocked-down') {
      this.at(scene, 'land', p, 0.65, 12, 0.35);
      this.say(scene, p, 'down', 0.5);
    }
    if (clip === 'film' && this.rested('phone', 1.5)) this.at(scene, 'phone', head, 0.12, 8);
    if (clip === 'panic' && this.random() < 0.6 && this.rested('panic', 1.2)) this.say(scene, p, 'ouch', 0.34);
    if (clip === 'swim' && !(this.now < (this.wet.get(p.id) ?? 0))) {
      this.at(scene, 'plunge', p, 0.5, 14);
      if (this.random() < 0.7) this.say(scene, p, this.random() < 0.5 ? 'down' : 'ouch', 0.42);
    }
    // From the edge into the water, or back out of it, is hardly a splash.
    if (clip === 'cling' || clip === 'haul-out') {
      this.at(scene, 'dip', p, 0.32, 10);
      if (clip === 'cling') this.say(scene, p, 'hey', 0.4);
    }
    if (clip === 'sneeze') this.voice(scene, p, 'sneeze', 0.6, 'sneeze');
    if (clip === 'found') this.say(scene, p, 'hey', 0.5);
    if (clip === 'net') this.at(scene, 'swish', head, 0.3, 9, 0.4);
    if (clip === 'leap' && this.random() < 0.5) this.say(scene, p, 'effort', 0.3);
    if (clip === 'bumped') {
      this.at(scene, 'land', p, 0.4, 10, 0.3);
      this.say(scene, p, 'ouch', 0.42);
    }
    if ((clip === 'tumble' || clip === 'slide') && this.rested('spill', 0.5)) this.say(scene, p, this.random() < 0.5 ? 'down' : 'ouch', 0.42);
    if (clip === 'dodge') this.at(scene, 'swish', head, 0.22, 8);
    if (clip === 'get-up') this.say(scene, p, 'down', 0.3);
  }

  private cue(scene: Scene, p: Person, cue: Cue, around: number) {
    const head = { x: p.x, y: p.y + 1.3, z: p.z };
    const fighting = isMove(p.pose);
    switch (cue) {
      case 'step': {
        const ground = groundUnder(p, scene.status.game?.id), level = p.pose === 'run' || p.pose === 'panic' ? 0.2 : 0.13;
        if (scene.climate.snowCover > 0.3 && ground !== 'wood' && ground !== 'iceStep' && p.z < 150) return this.at(scene, 'snow', p, level, 6);
        if (ground === 'stone' && this.random() < scene.climate.wetness * 0.5) this.at(scene, 'puddle', p, level * 0.7, 6);
        return this.at(scene, ground, p, level, 6);
      }
      case 'jab': case 'cross': case 'kick':
        // At the dojo they hit the air and the posts. In a real fight the blow is heard when it lands.
        this.at(scene, 'swish', head, 0.11, 7);
        if (!fighting) this.at(scene, 'post', head, cue === 'jab' ? 0.14 : 0.24, 8);
        if (cue !== 'jab' && this.random() < (fighting ? 0.3 : 0.4) && this.rested('effort', 0.35)) this.say(scene, p, 'effort', 0.26);
        return;
      case 'swing': return this.at(scene, 'swish', head, 0.3, 9);
      case 'loose': return this.at(scene, p.gear.held === 'slingshot' ? 'sling' : 'bowstring', head, 0.5, 12);
      case 'cast': return this.at(scene, 'spell', head, 0.5, 13);
      case 'throw': return this.at(scene, 'swish', head, 0.3, 9);
      case 'nibble':
        if (this.rested('nibble', 1.2)) this.at(scene, 'nibble', { x: p.x + Math.sin(p.yaw) * 4, y: 0, z: p.z + Math.cos(p.yaw) * 4 }, 0.2, 9);
        if (this.random() < 0.35 && this.rested('reel', 5)) this.at(scene, 'reel', head, 0.12, 8, 0.4);
        if (this.random() < 0.3 && this.rested('cast', 6)) this.at(scene, 'cast', head, 0.22, 9, 1.8);
        return;
      case 'talk':
        if (p.pose === 'sell' && this.random() < 0.4 && this.rested('coins', 2.5)) this.at(scene, 'coins', head, 0.12, 8, 1.4);
        if (this.rested(`talk${p.id}`, 3)) this.mumble(scene, p, p.pose === 'sell' ? 'happy' : 'calm', around > 6 ? 0.32 : 0.48);
        return;
      case 'argue': return this.mumble(scene, p, 'cross', 0.5);
      case 'hey':
        if (this.random() < 0.3 && this.rested('hey', 4)) this.say(scene, p, 'hey', 0.22);
        return;
      case 'hooray':
        if (this.rested('hooray', 3.5)) this.at(scene, 'smallCheer', head, around > 3 ? 0.3 : 0.16, 9);
        return;
      case 'hammer': return this.at(scene, 'hammer', head, 0.25, 9);
      case 'anvil': return this.at(scene, 'anvil', head, around > 4 ? 0.15 : 0.25, 12);
      case 'quench': return this.at(scene, 'quench', head, 0.34, 9);
      case 'pick':
        this.at(scene, 'pick', { x: p.x + Math.sin(p.yaw) * 0.6, y: p.y + 0.5, z: p.z + Math.cos(p.yaw) * 0.6 }, around > 4 ? 0.16 : 0.24, 9);
        if (this.random() < 0.15 && this.rested('effort', 0.6)) this.say(scene, p, 'effort', 0.16);
        return;
      case 'axe': return this.at(scene, 'axe', head, 0.24, 10);
      case 'ladle':
        if (this.random() < 0.5 && this.rested('ladle', 1)) this.at(scene, 'ladle', head, 0.13, 7);
        return;
      // A whole table of soup eaters would be unbearable. One at a time is a character trait.
      case 'number': return this.voice(scene, p, `number${Math.floor(this.random() * 6)}`, 0.42, 'number');
      case 'teeth':
        if (this.rested('teeth', 0.7)) this.at(scene, 'chatter', head, 0.16, 7);
        return;
      case 'paddle':
        this.wet.set(p.id, this.now + 3);
        if (this.rested('paddle', 0.3)) this.at(scene, 'dip', p, 0.13, 8);
        return;
      case 'plop': return this.at(scene, 'sit', p, 0.4, 10);
      case 'tumble': return this.at(scene, 'land', p, 0.3, 9);
      case 'slurp':
        if (this.random() < 0.6 && this.rested('slurp', 1.4)) this.at(scene, 'slurp', head, 0.13, 6);
        return;
      case 'spoon':
        if (this.random() < 0.6 && this.rested('spoon', 0.8)) this.at(scene, 'cutlery', head, 0.1, 6);
        return;
      case 'knife':
        if (this.random() < 0.3 && this.rested('knife', 3)) this.at(scene, 'knife', head, 0.14, 7);
        return;
      case 'tiptoe':
        this.at(scene, scene.climate.snowCover > 0.3 && p.z < 150 ? 'snow' : groundUnder(p), p, 0.07, 6);
        if (scene.shot.kind.startsWith('sneak') && scene.shot.subjects[0] === p.id) this.tiptoe();
        return;
      case 'box': return this.at(scene, 'box', p, 0.09, 6);
      case 'rummage':
        if (p.pose === 'rummage') this.at(scene, 'scrap', { x: p.x, y: 0.6, z: p.z }, 0.26, 9);
        return;
      case 'shout':
        if (this.random() < 0.6 && this.rested('shout', 0.4)) this.voice(scene, p, `shout${Math.floor(this.random() * 3)}`, 0.34, 'shout');
        return;
      case 'sob':
        if (this.rested('sob', 2)) this.voice(scene, p, 'sob', 0.34, 'sob');
        return;
      case 'snore':
        // Only some people do it.
        if (p.pose !== 'out-cold' && p.id % 3) return;
        return this.at(scene, 'snore', { x: p.x, y: p.y + 0.2, z: p.z }, 0.2, 6);
    }
  }

  say(scene: Scene, p: Person, what: 'effort' | 'ouch' | 'down' | 'hey', level: number) {
    this.voice(scene, p, what, level, what);
  }
  private mumble(scene: Scene, p: Person, mood: Mood, level: number) {
    this.voice(scene, p, `${mood}${Math.floor(this.random() * 3)}`, level, mood);
  }
  /** Remembers what people sounded like the last few times, so that the same person keeps the same voice. */
  private voice(scene: Scene, p: Person, what: string, level: number, words: Words) {
    const h = this.heard(scene, { x: p.x, y: p.y + 1.5, z: p.z }, 7.5);
    if (h.level * level < 0.004) return;
    const key = `${p.id} ${what}`;
    const known = this.kept.get(key);
    if (known) {
      this.kept.delete(key);
      this.kept.set(key, known);
    }
    if (this.kept.size > 160) this.kept.delete(this.kept.keys().next().value!);
    this.playFrom(this.kept, key, { kind: 'voice', of: p.id, words }, h.level * level, h.pan, { far: 1 - h.level });
  }

  /** It creaks, somebody shouts, and it falls. */
  private trees(scene: Scene) {
    const { status: { felled }, trees, time, people } = scene;
    for (const { tree, at, by } of felled) {
      let fall = this.falls.get(tree);
      if (fall?.at !== at) this.falls.set(tree, (fall = { at, heard: 0 }));
      const { x, y, z, wood } = trees[tree], elder = wood === 'elder';
      for (; fall.heard < FALL.length && time >= at + FALL[fall.heard][0]; fall.heard++) {
        const [when, what] = FALL[fall.heard];
        // Old news: the page has just opened, or was asleep.
        if (time - at - when > 0.7) continue;
        // The band stops for the giant one.
        if (elder && what === 'creak' && scene.shot.kind === 'timber') this.desk.duck(0.15, CREAKS + 3);
        if (what === 'creak') this.at(scene, 'creak', { x, y: y + 1.5, z }, elder ? 0.7 : 0.5, elder ? 30 : 14, 0, 0);
        else if (what === 'fall') this.at(scene, elder ? 'giantFall' : 'treeFall', { x, y: y + 2, z }, elder ? 0.95 : 0.7, elder ? 45 : 18, 0, 0);
        else {
          const p = people.find((p) => p.id === by);
          if (p) this.voice(scene, p, 'timber', 0.8, 'timber');
        }
      }
    }
  }

  /** Crates come down under a parachute, and land with a crunch. They creak open when somebody has got the lid off. */
  private crates(scene: Scene) {
    const { supplies } = scene.status.battle!;
    for (const s of supplies) {
      if (s.kind !== 'crate') continue;
      const before = this.landing.get(s.id);
      if (before === undefined && s.landsAt - scene.time > 5) this.at(scene, 'flutter', { x: s.x, y: 25, z: s.z }, 0.25, 30, 2);
      if (before !== undefined && before < s.landsAt && scene.time >= s.landsAt) this.at(scene, 'crate', { x: s.x, y: 1, z: s.z }, 0.7, 20);
      this.landing.set(s.id, scene.time);
      if (s.prize) this.full.add(s.id);
      else if (this.full.delete(s.id)) this.at(scene, 'trapdoor', { x: s.x, y: 1, z: s.z }, 0.6, 18);
    }
    if (this.landing.size > 60) { this.landing.clear(); this.full.clear(); }
  }
}

const METAL = new Set<ItemId>(['frying-pan', 'iron-sword', 'spear', 'golden-rod', 'war-hammer', 'battle-axe', 'katana', 'trident', 'tide-hook', 'sun-blade']);
/** What being hit with something sounds like. */
export function soundOf(weapon: ItemId): OneShot {
  if (weapon === 'rubber-chicken') return 'squeak';
  // Wet, and not at all sharp.
  if (weapon === 'swordfish') return 'slap';
  return METAL.has(weapon) ? 'clang' : 'bonk';
}

const onPlot = (p: { x: number; z: number; w: number; d: number }, x: number, z: number) => Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2;

/** What someone is walking on. */
export function groundUnder({ x, y = 0, z, aboard = null }: { x: number; y?: number; z: number; aboard?: number | null }, game?: string): 'iceStep' | 'grass' | 'sand' | 'wood' | 'stone' | 'dirt' {
  // The stage of musical chairs.
  if (game === 'chairs' && y > 0.2) return 'wood';
  // Decks, and the jetties at both ends of the crossing.
  if (aboard !== null) return 'wood';
  // The course at Wallop Bay.
  if (z > PLOTS.gauntlet.z - PLOTS.gauntlet.d / 2 + 8 && z < WALLOP.z(185) && Math.abs(x - PLOTS.gauntlet.x) < PLOTS.gauntlet.w / 2 + 1 && y > -0.35) return 'wood';
  // The deck of Whale Bay, where the triathlon begins.
  if (y > 0.2 && deckAt(x, z) !== null) return 'wood';
  // Tiles, paving and planks round the pool of the Deep End.
  if (onPlot(PLOTS.deepend, x, z)) return 'stone';
  if (onFarhaven(x, z)) return y > 0.4 && z > QUAY.z0 + OVERSEAS ? 'wood' : z > FARHAVEN.z + 34 ? 'sand' : 'grass';
  if (y > 0.4 && z > QUAY.z0 && x > QUAY.x0 && z < JETTY.z1 && x < QUAY.x1 + 2) return 'wood';
  if (Math.abs(x - PIER.x) < PIER.halfWidth + 1.5 && z > PIER.z0) return 'wood';
  if (y > CROWN.y - 1 && Math.hypot(x - CROWN.x, z - CROWN.z) < CROWN.lake) return 'iceStep';
  if (onPlatform(x, z) || (x > DECK.x0 && x < DECK.x1 && z > DECK.z0 && z < DECK.z1)) return 'wood';
  const track = trackAt(x, z);
  if (track && Math.abs(track.u) < HALF) return 'dirt';
  const off = offCoast(x, z);
  if (off > -11.5 && off < 60 && sandAt(x, z) > 0.5) return 'sand';
  if (onPlot(PLOTS.mine, x, z)) return 'stone';
  if (onPlot(PLOTS.scrapyard, x, z) || onPlot(PLOTS.forge, x, z)) return 'dirt';
  return inSquare(x, z) || onStreet(x, z, 1.6) ? 'stone' : 'grass';
}
