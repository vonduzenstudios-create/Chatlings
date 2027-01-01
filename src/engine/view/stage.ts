import * as THREE from 'three';
import { STATUES } from '../../models/catalogue';
import type { Clearing, Clip, FigureLook, Models } from '../../shared';
import type { Person, Pose, TownStatus } from '../feed';
import { goneAt } from '../heal/fallen';
import { drillsOf, isFistPose, isHurt, isSudden } from '../fight/moves';
import type { Climate } from '../scene';
import { TEAMS } from '../games/paintball/field';
import { KIND_NUMBER } from '../games/tomato/kinds';
import type { TomatoFacts } from '../games/tomato/yard';
import { dayTimeAt, seasonAt, snowCoverAt, strikesBetween, weatherAt, wetnessAt, yearAt, type Weather } from '../sim/climate';
import type { Stall } from '../sim/stands';
import type { World } from '../sim/world';
import { Ground } from '../brawl/ground';
import { Wildlife } from './animals';
import { Flocks } from './flocks';
import { ArenaView } from './arena';
import { Audience } from './audience';
import { Celebration } from './celebration';
import { Departed } from './departed';
import { Finds } from './finds';
import { ForgeView } from './forge';
import { GameViews } from './games';
import { BEAT } from '../games/pull/field';
import { STRANGERS } from '../sea/fight';
import { NewLand } from './newLand';
import { SeaView } from './sea';
import { FightLight } from './fightLight';
import { ProjectsView } from './projects';
import { omenOf, Sky } from './sky';
import { dressGround, groundHeight, makeTerrain, type Terrain } from './terrain';
import { Traffic } from './traffic';
import { afloat, basinWater } from './water';
import { seatAt } from '../fair/rides';
import { leanAt, POOL, TOWER } from '../skate/pool';
import { FairView } from './fair';
import { LiftView } from './lift';
import { GuardDogView } from './guardDog';
import { Mobs } from './mobs';
import { Stretchers } from './stretchers';
import { WeatherView } from './weather';
import { WoodlandView } from './woodland';

/** `clearing` is what people may not stand in the way of. */
export interface View { element: HTMLElement; camera: THREE.PerspectiveCamera; clearing: Clearing }

/** Metres per second that match each way of walking at its normal speed. */
const PACES: Partial<Record<Clip, number>> = { walk: 1.5, run: 3.3, panic: 4.4, sneak: 0.8, shuffle: 0.5, strut: 1.3, swim: 1.6, haul: 1.3, bear: 1.5, 'bear-run': 3.3, 'hands-up': 2.3, crawl: 2.6, 'push-bike': 3.3, serve: 3.3 };
/** How long someone stays white after a blow. */
const FLASH_TIME = 0.22;
const DROP_TIME = 4.5;
const DROP_FROM = 13;
const BEAM_TIME = 8;

interface Arrival { start: number; beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> }

/** The 3D world on screen: one scene, drawn once for each camera. */
export class Stage {
  readonly scene = new THREE.Scene();
  dayTime = 0;
  private renderer: THREE.WebGLRenderer;
  private terrain: Terrain;
  readonly celebration = new Celebration();
  private sky: Sky;
  private weather: WeatherView;
  climate: Climate = climateAt(0, 0, 0, 1);
  /** 1 in ordinary weather. The gods clear the sky for a battle, which brings a storm of its own. */
  private free = 1;
  private age: number | null = null;
  private traffic: Traffic;
  private fair: FairView;
  private lift: LiftView;
  readonly wildlife: Wildlife;
  private flocks: Flocks;
  /** What the people in the stands of the event venues do. The views of the events say how exciting it is. */
  readonly audience = new Audience();
  private arena: ArenaView;
  private woodland: WoodlandView;
  private projects: ProjectsView;
  private dog = new GuardDogView();
  private mobs: Mobs;
  private stretchers: Stretchers;
  private forge = new ForgeView(this.celebration);
  private finds: Finds;
  private departed = new Departed();
  private games: GameViews;
  private sea = new SeaView();
  private newLand: NewLand;
  private fightLight = new FightLight();
  /** Bodies of strangers such as pirates, by how far their id is past STRANGERS. */
  private strangers: Stage['figures'] = [];
  private figures: { index: number; rev: number; clip: string; visible: boolean; hitAt: number; speed: number; pose: Pose; stain: number; stone: number; gone: number }[] = [];
  private arrivals = new Map<number, Arrival>();

  constructor(private canvas: HTMLCanvasElement, private models: Models, world: World) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.autoClear = false;
    this.terrain = makeTerrain(world, models.field);
    this.sky = new Sky(this.scene);
    this.weather = new WeatherView(models.field.drift);
    this.scene.add(this.terrain.object, this.sky.object, this.celebration.object, this.fightLight.object, models.field.object, models.crowd.object, models.animals.object, this.weather.object, this.dog.object, this.forge.object);
    for (const p of world.placements) models.field.add(p.model, p);
    // On top of the plain water that their models have.
    const basins = world.placements.flatMap(({ model, x, y, z }) => (model === 'monument' ? [{ x, y: y + 0.795, z, r: 9.66 }] : model === 'side_fountain' ? [{ x, y: y + 0.795, z, r: 3.57 }] : model === 'fountain' ? [{ x, y: y + 0.675, z, r: 2.36 }] : []));
    this.scene.add(basinWater(this.terrain.sea, basins));
    this.traffic = new Traffic(models.field);
    this.fair = new FairView(models.field);
    this.lift = new LiftView(models.field);
    this.stretchers = new Stretchers(models.field);
    this.woodland = new WoodlandView(models.field, this.celebration, world.trees);
    this.projects = new ProjectsView(models.field, this.celebration);
    this.newLand = new NewLand(models.field, this.terrain.matte, this.terrain.sea);
    this.wildlife = new Wildlife(models.animals, world);
    this.flocks = new Flocks(models.animals, world);
    this.mobs = new Mobs(models.animals, this.celebration, new Ground(world));
    this.arena = new ArenaView(models, this.celebration, this.audience);
    this.finds = new Finds(models, this.celebration);
    this.games = new GameViews(this.scene, models, this.celebration, this.audience);
    this.scene.add(this.lift.object, this.arena.object, this.mobs.object, this.finds.object, this.sea.object, this.newLand.object, this.projects.object, this.departed.object);
    // Never seen. As long as it is here, the shader of these beams is kept.
    const beam = new THREE.Mesh(BEAM, beamMaterial());
    beam.visible = false;
    this.scene.add(beam);
  }

  /** Takes the pictures of the trees for wide shots, in small steps so that everything else goes on. */
  async photograph(): Promise<void> {
    let since = performance.now();
    for (const _ of this.models.field.photograph(this.renderer)) if (performance.now() - since > 30) {
      await new Promise((done) => setTimeout(done));
      since = performance.now();
    }
  }

  /** When the ground round a place is there. */
  groundReady(near: { x: number; z: number }) { return this.terrain.land.ready(near); }

  /**
   * Gets ready for everything that may come into view, a small step at a time. Shapes are made and shaders are compiled when
   * they are first drawn, which would hold up the picture just when something new happens.
   */
  *rehearse() {
    yield* this.games.rehearse();
    yield* this.sea.rehearse();
    yield this.finds.rehearse();
    // The graphics card goes on compiling by itself after this.
    this.renderer.compile(this.scene, new THREE.PerspectiveCamera());
    yield;
    yield* this.models.crowd.rehearse();
    yield* this.models.field.rehearse();
    yield* this.models.animals.rehearse();
  }

  /** Show a newborn coming down from the sky on a beam of light. */
  welcome(id: number, time: number) {
    const beam = new THREE.Mesh(BEAM, beamMaterial());
    beam.visible = false;
    this.scene.add(beam);
    this.arrivals.set(id, { start: time, beam });
  }

  /** The main camera has just turned to someone with a find, so it rises again for everyone to see. */
  reveal(id: number, time: number) { this.finds.reveal(id, time); }

  get night() { return this.sky.night; }
  /** The weather makes way for a battle. */
  get cleared() { return this.free < 0.05; }
  get engines() { return this.traffic.engines; }
  /** What drives in the streets now and in the next seconds. */
  streets(seconds: number) { return this.traffic.ahead(seconds); }
  get animals() { return [...this.wildlife.all, ...this.flocks.near, ...this.mobs.all]; }

  clipOf(id: number) {
    const f = this.figures[id];
    return f?.visible ? this.models.crowd.playing(f.index) : null;
  }

  private taller = (id: number) => this.tallerOf(id);

  /** How much higher the top of somebody's head is than on an ordinary body. For what floats over them, and for the cameras. */
  tallerOf(id: number): number {
    const f = id < STRANGERS ? this.figures[id] : this.strangers[id - STRANGERS];
    return f ? this.models.crowd.taller(f.index) : 0;
  }

  /** How far above their feet's resting place someone is still floating. */
  liftOf(id: number, time: number): number {
    const a = this.arrivals.get(id);
    if (!a) return 0;
    const t = Math.min(1, Math.max(0, (time - a.start) / DROP_TIME));
    return DROP_FROM * (1 - t) ** 2;
  }

  update(dt: number, time: number, people: readonly Person[], others: readonly Person[], { battle, airship, game, trip, brawls, event, opened, felled, dog, sea, wilds, stretchers, project }: Pick<TownStatus, 'battle' | 'airship' | 'game' | 'trip' | 'brawls' | 'event' | 'opened' | 'felled' | 'dog' | 'sea' | 'wilds' | 'stretchers' | 'project'>, eyes: readonly THREE.Vector3[]) {
    const age = time - opened;
    this.dayTime = dayTimeAt(age);
    this.free = Math.min(1, Math.max(0, this.free + (battle && battle.phase !== 'won' ? -dt : dt) / 12));
    this.climate = climateAt(this.age ?? age, age, opened, this.free);
    this.age = age;
    afloat.clear();
    this.sky.update(this.dayTime, time, this.terrain, dt, battle && omenOf(battle.phase, event ? event.startsAt - time : 0), this.climate);
    dressGround(this.terrain, this.climate, this.sky.night);
    this.terrain.cover.update(dt);
    this.weather.update(dt, this.climate, this.sky.night, this.sky.air);
    this.models.field.setClimate(this.climate);
    this.models.field.setNight(this.sky.night);
    this.fightLight.update(dt, brawls, this.sky.night);
    this.traffic.update(dt, time, people, brawls, trip, game?.id === 'bulls' || game?.id === 'tomato', !wilds.isle);
    this.fair.update(time);
    this.lift.update(time);
    this.mobs.update(dt, time, people, wilds, eyes);
    this.flocks.update(dt, eyes, this.sky.night);
    this.wildlife.update(dt, people, brawls, this.traffic.engines, this.sky.night);
    this.arena.update(dt, time, battle, people, others, airship, eyes[0], this.taller);
    this.games.update(dt, time, game, people, this.sky.night);
    this.dog.update(dt, time, dog, people, this.sky.night);
    this.sea.update(dt, time, sea, people, others, this.sky.night);
    this.newLand.update(dt, time, sea.explore, people);
    this.stretchers.update(time, stretchers, people);
    this.celebration.update(time);
    this.audience.update(dt);
    if (game?.id === 'tomato' && game.facts) this.models.crowd.setSplat(KIND_NUMBER[(game.facts as TomatoFacts).kind]);
    for (const p of people) this.dress(p, time, dt);
    for (const p of others) this.dress(p, time, dt);
    this.woodland.update(time, felled, people, (id) => this.clipOf(id), eyes, this.sky.night);
    this.forge.update(time, people, (id) => this.clipOf(id), eyes, this.sky.night);
    this.projects.update(time, project, people, (id) => this.clipOf(id), eyes, this.sky.night);
    this.finds.update(time, people, eyes, this.taller);
    this.departed.update(time, people);
    for (const [id, a] of this.arrivals) {
      const age = time - a.start;
      const p = people[id];
      a.beam.visible = true;
      a.beam.position.set(p.x, p.y, p.z);
      a.beam.material.uniforms.strength.value = Math.min(1, age * 2) * Math.min(1, Math.max(0, (BEAM_TIME - age) / 2.5));
      a.beam.material.uniforms.time.value = time;
      if (age > BEAM_TIME) {
        this.scene.remove(a.beam);
        a.beam.material.dispose();
        this.arrivals.delete(id);
      }
    }
    this.models.field.update(dt);
    this.models.crowd.update(dt);
  }

  private dress(p: Person, time: number, dt: number) {
    const { crowd } = this.models;
    const [list, i] = p.id < STRANGERS ? [this.figures, p.id] : [this.strangers, p.id - STRANGERS];
    let f = list[i];
    if (!f && !p.visible && list === this.strangers) return;
    if (!f) f = list[i] = { index: crowd.add(lookOf(p)), rev: p.rev, clip: '', visible: true, hitAt: -Infinity, speed: 0, pose: p.pose, stain: 0, stone: 0, gone: 0 };
    if (f.rev !== p.rev) {
      f.rev = p.rev;
      crowd.setLook(f.index, lookOf(p));
    }
    const visible = p.visible || p.stall !== null;
    if (f.visible !== visible) {
      f.visible = visible;
      crowd.setVisible(f.index, visible);
      if (!visible) this.audience.leave(p.id);
    }
    if (p.stall) return this.seat(p.id, f, p.stall, time);
    if (!visible) return;
    const lift = this.liftOf(p.id, time);
    if (p.seat) {
      const s = seatAt(p.seat, time);
      crowd.setTransform(f.index, s.x, s.y, s.z, s.yaw, s.tilt, s.tips);
    } else {
      // On the walls of the skatepark, everybody stands at right angles to the wall.
      const lean = p.x < POOL.x + POOL.r + 1 && p.x > POOL.x - TOWER.x && p.z > POOL.z - POOL.r - 1 && p.pose !== 'swim' ? leanAt(p.x, p.y, p.z) : null;
      if (lean) crowd.setTransform(f.index, p.x, p.y, p.z, p.yaw, lean.tilt, lean.toward - p.yaw);
      else crowd.setTransform(f.index, p.x, p.y + lift, p.z, p.yaw);
    }
    const clip = lift > 0.05 ? 'float' : clipFor(p, time);
    // Nobody can hold still in deep water.
    const rate = clip === 'statue' ? 0 : clip === 'swim' ? Math.max(0.6, p.speed / PACES.swim!) : clip in PACES ? p.speed / PACES[clip]! : 1;
    // The same clip again, when it stops or goes on.
    const key = rate ? clip : `${clip}, held`;
    if (key !== f.clip) {
      f.clip = key;
      const blow = BLOWS.has(p.pose) || isSudden(p.pose);
      // The first clip ends exactly as the second begins, but somewhere else.
      const joined = clip === 'crouch' && f.pose === 'haul-out';
      if (isHurt(p.pose)) f.hitAt = time;
      crowd.play(f.index, clip, {
        fade: joined ? 0 : blow ? 0.08 : 0.25,
        speed: rate,
        // Blows have to land when the battle says they do.
        from: blow || joined || clip === 'quench' ? 0 : clip === 'statue' ? ((p.id * 7 + Math.floor(time) * 3) % STATUES) + 0.5 : clip === 'heave' || clip === 'heave-left' ? onTheBeat(p, time) : undefined,
      });
    } else if (rate && clip in PACES && p.speed !== f.speed) crowd.play(f.index, clip, { speed: rate });
    f.speed = p.speed;
    f.pose = p.pose;
    if (f.stone !== p.stone) {
      // Stone creeps up over them, and is washed off faster.
      f.stone = p.stone > f.stone ? Math.min(p.stone, f.stone + dt * 1.6) : Math.max(p.stone, f.stone - dt * 2.5);
      crowd.setStone(f.index, f.stone);
      if (!f.stone) f.stain = 0;
    } else if (f.stain !== p.stain && !f.stone) {
      // A splat is there at once. Washing takes a moment.
      f.stain = p.stain > f.stain ? Math.min(p.stain, f.stain + dt * 5) : Math.max(p.stain, f.stain - dt * 0.7);
      crowd.setStain(f.index, f.stain);
    }
    const gone = p.fade ? goneAt(p.fade, time) : 0;
    if (gone !== f.gone) crowd.setGone(f.index, (f.gone = gone));
    const sinceHit = time - f.hitAt;
    if (sinceHit < Infinity && !gone) {
      crowd.setFlash(f.index, Math.max(0, 1 - sinceHit / FLASH_TIME) * 0.14);
      if (sinceHit > FLASH_TIME) f.hitAt = -Infinity;
    }
  }

  /** Somebody in the stands of an event. */
  private seat(id: number, f: Stage['figures'][number], stall: Stall, time: number) {
    const { crowd } = this.models, w = this.audience.watch(id, stall, time), key = w.still ? `${w.clip}, held` : w.clip;
    crowd.setTransform(f.index, w.x, w.y, w.z, w.yaw);
    if (key === f.clip) return;
    f.clip = key;
    crowd.play(f.index, w.clip, { fade: 0.25, speed: w.still ? 0 : 1 });
  }

  render(views: View[]) {
    const { renderer, canvas } = this;
    const box = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    const w = Math.round(box.width), h = Math.round(box.height);
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) renderer.setSize(w, h, false);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    if (views.length) afloat.settle(this.terrain.sea, views[0].camera.position);
    for (const { element, camera, clearing } of views) {
      const r = element.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const y = box.bottom - r.bottom;
      renderer.setViewport(r.left - box.left, y, r.width, r.height);
      renderer.setScissor(r.left - box.left, y, r.width, r.height);
      camera.aspect = r.width / r.height;
      // From up in the air nothing is close, and then land that is kilometres away can be drawn more exactly.
      const { x, y: up, z } = camera.position;
      camera.near = Math.min(3, Math.max(0.3, (up - Math.max(0, groundHeight(x, z)) - 12) * 0.05));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      this.sky.follow(camera);
      this.terrain.follow(camera);
      this.weather.follow(camera);
      this.fightLight.follow(camera.position, camera.getWorldDirection(AHEAD));
      this.games.prepare(camera, r.height * ratio);
      this.models.field.prepare(camera, r.height * ratio, this.sky.daylight);
      this.models.crowd.prepare(camera, r.height * ratio, clearing);
      this.models.animals.prepare(camera, r.height * ratio);
      this.dog.prepare(camera);
      // Each camera keeps a different set of people and things, so each needs its own shadows.
      renderer.shadowMap.needsUpdate = true;
      renderer.render(this.scene, camera);
    }
  }

  get sunDirection() { return this.sky.sunDirection; }
  get info() { return this.renderer.info; }
}

/** `free` is how much of the weather gets through. What lies on the ground stays. */
function climateAt(before: number, age: number, opened: number, free: number): Climate {
  const w: Weather = { ...weatherAt(age) };
  for (const key of ['rain', 'snow', 'fog', 'storm', 'cloud'] as const) w[key] *= free;
  return {
    ...w, season: seasonAt(age), year: yearAt(age), snowCover: snowCoverAt(age), wetness: wetnessAt(age),
    lightning: free === 1 ? strikesBetween(before, age).map((at) => at + opened) : [],
  };
}

function lookOf(p: Person): FigureLook {
  if (p.paint) {
    // The team's shirt and mask, instead of whatever they came in.
    const { team, by } = p.paint;
    return { appearance: { ...p.appearance, topColor: TEAMS[team].color }, gear: { ...p.gear, top: null, hat: null, back: null, held: null }, tool: by === null ? 'paint-gun' : 'paint-splat', paint: by === null ? undefined : TEAMS[by].color, pack: null };
  }
  if (p.crew !== null) {
    // Their hands take what the job needs, see the clips.
    return { appearance: { ...p.appearance, topColor: TEAMS[p.crew]?.color ?? '#f6f3ea' }, gear: { ...p.gear, top: null, hat: null, back: null }, crew: true, tool: TOOLS[p.pose] ?? null, pack: null };
  }
  if (p.board && !(p.pose in TOOLS)) return { appearance: p.appearance, gear: p.gear, tool: 'skateboard', paint: DECKS[(p.id * 7) % DECKS.length], pack: p.pack, slung: p.slung };
  return { appearance: p.appearance, gear: p.gear, tool: TOOLS[p.pose] ?? null, pack: p.pack, slung: p.slung };
}

/** Colours of skateboards. */
const DECKS = ['#ff5d73', '#ffc83d', '#3ec6e0', '#8f6bff', '#5fd068', '#ff8a3d', '#ff77c8', '#f4f1e8'];

const TOOLS: Partial<Record<Pose, FigureLook['tool']>> = { carry: 'crate', film: 'phone', box: 'cardboard-box', 'box-sneeze': 'cardboard-box', stalk: 'glowberry', 'hold-still': 'glowberry', offer: 'glowberry', tend: 'medic-bag', bear: 'medic-bag', 'bear-run': 'medic-bag', 'medic-stand': 'medic-bag', 'medic-walk': 'medic-bag', 'medic-run': 'medic-bag' };

/** Everybody on a rope heaves in time, the two sides by turns, with a wave running back through each of them. */
const onTheBeat = (p: Person, time: number) => (((time + (Math.cos(p.yaw) > 0 ? 0 : BEAT / 2) - (p.id % 7) * 0.02) % BEAT) + BEAT) % BEAT;

const BLOWS = new Set<Pose>(['swing', 'shoot', 'cast', 'throw', 'dodge', 'floored', 'get-up', 'count', 'sneeze', 'box-sneeze', 'found', 'net', 'fire', 'leap', 'haul-out', 'dive', 'plop', 'bumped', 'lob', 'skate-flip']);

/** Mixes clips by person and time, so a crowd doing the same thing isn't doing it in step. */
function clipFor({ pose, id, speed, style }: Person, time: number): Clip {
  const turn = (every: number) => Math.floor((time + id * 1.37) / every) * 7919 + id * 104729;
  const moving = speed > 0;
  if (isFistPose(pose)) return pose;
  switch (pose) {
    case 'walk': return 'walk';
    case 'haul': return 'haul';
    case 'pack': case 'hammer': return 'hammer';
    case 'fish': return 'fish';
    case 'chop': return 'chop';
    case 'mine': return 'mine';
    case 'build': return 'hammer';
    case 'train': {
      const drills = drillsOf(style);
      return drills[turn(4) % drills.length];
    }
    case 'sell': return turn(6) % 3 === 0 ? 'wave' : 'talk';
    case 'carry': return 'load';
    case 'chat': return turn(3) % 2 ? 'talk' : 'idle';
    case 'argue': return 'argue';
    case 'cook': return 'cook';
    case 'smith': return 'forge';
    case 'eat': return 'eat';
    case 'pray': return 'pray';
    case 'cheer': return 'cheer';
    case 'sit': return 'sit';
    case 'sleep': return 'sleep';
    case 'run': case 'guard': case 'swing': case 'float':
    case 'shoot': case 'cast': case 'throw': case 'dodge': case 'panic': case 'tumble': case 'slide':
    case 'heave': case 'heave-left': case 'skid': case 'skid-left':
    case 'show-off': case 'film': case 'sob': case 'egg-on': case 'out-cold': case 'get-up':
    case 'whee': case 'grip': case 'astride':
    case 'strut': case 'plop': case 'bumped':
    case 'wobble': case 'leap': case 'cling': case 'haul-out': case 'swim': case 'shiver': case 'quench': return pose;
    case 'dice': case 'serve': case 'present': return pose;
    case 'dive': case 'crawl': case 'pedal': case 'no-hands': case 'push-bike': return pose;
    case 'slump': case 'lob': case 'scoop': case 'scrub': return pose;
    case 'down': case 'floored': return 'knocked-down';
    case 'dangle': case 'hoist': case 'glide': case 'balloon': return 'hang';
    case 'hide': return 'crouch';
    case 'unpack': return 'unpack';
    // Holding still is the same as tiptoeing, stopped in the middle of a step.
    case 'sneak': case 'freeze': case 'stalk': case 'hold-still': return 'sneak';
    case 'offer': return 'offer';
    case 'box': return moving ? 'shuffle' : 'crouch';
    // They stand and look on, without any waving or dancing.
    case 'medic-stand': return 'idle';
    case 'medic-walk': return 'walk';
    case 'medic-run': return 'run';
    case 'tend': case 'bear': case 'bear-run': case 'limp': return pose;
    case 'count': case 'sneeze': case 'found': case 'net': case 'statue': case 'aim': case 'fire': case 'hands-up': return pose;
    case 'skate': case 'skate-low': case 'skate-cool': case 'skate-wobble': case 'skate-grab': case 'skate-spread': case 'skate-kick': case 'skate-flip': case 'skate-sofa': return pose;
    case 'box-sneeze': return 'sneeze';
    case 'rummage': return 'load';
    case 'stand': return turn(9) % 7 === 0 ? 'wave' : turn(14) % 9 === 0 ? 'dance' : 'idle';
  }
}

const AHEAD = new THREE.Vector3();
const BEAM = new THREE.CylinderGeometry(0.75, 1.15, 90, 24, 1, true).translate(0, 45, 0);

function beamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { strength: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying vec2 at; varying vec3 n, eye; void main() {
      at = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); eye = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float strength, time; varying vec2 at; varying vec3 n, eye; void main() {
      float core = pow(abs(dot(normalize(n), normalize(eye))), 1.6);
      float dust = .8 + .2 * sin(at.y * 160. + time * 6. + sin(at.x * 25.) * 2.);
      gl_FragColor = vec4(vec3(1., .88, .6) * core * dust * strength * .3 * smoothstep(1., .25, at.y), 1.); }`,
  });
}
