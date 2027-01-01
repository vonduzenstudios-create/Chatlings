import type { FightClip } from './fighting';
import type { Camera, Object3D, Texture, Vector3, WebGLRenderer } from 'three';
import type { Gear, ItemId } from './items';
import type { Vec3 } from './layout';
import type { MobKind } from './mobs';
import type { GoodsId } from './packs';
import type { Appearance } from './people';

/**
 * How the engine uses 3D models. src/models builds all of this; the engine never touches a mesh itself.
 *
 * Rules for every model: 1 unit = 1 metre, +y up, standing on y = 0, centred on x and z, front facing +z.
 *
 * The screen has two cameras, so each frame goes:
 *   update(dt) once, then for each camera: prepare(camera), draw.
 */

/** What is known about a model without loading any 3D code. Lives in src/models/catalogue.ts. */
export interface ModelInfo {
  /** Size on the ground at scale 1: w along x, d along z. */
  w: number; d: number;
  h: number;
  /** True for things a camera must not look through, such as houses. */
  solid: boolean;
  /** For things that a camera sees past in some places, such as arches: only these parts block its view. Each is x0, x1, y0, y1, z0, z1. */
  boxes?: [number, number, number, number, number, number][];
  /** Useful points on the model, measured from its centre: door, seats, wheels… */
  anchors?: Record<string, Vec3[]>;
}

export interface PlaceOptions {
  x: number; y: number; z: number; yaw: number; scale?: number; seed?: number;
  /** How far it is tipped over on its foot, towards its front, in radians. For trees that fall. */
  tilt?: number;
  /** Which way it tips instead, in radians from its front. */
  tips?: number;
  /** How much a vehicle climbs for every metre forwards. */
  climb?: number;
}

export interface FieldClimate {
  /** 0 to 4. Whole numbers are the first morning of spring, summer, fall and winter. */
  year: number;
  /** How much snow lies on things, how wet they are and how hard the wind blows, each from 0 to 1. */
  snowCover: number;
  wetness: number;
  wind: number;
}

/** Where leaves fall, petals drift and fireflies dance: near the plants they come from. */
export interface Drift {
  /** A small map of the land round the place that `look` was last called for, from 0 to 1. Red is leaves, green petals and blue fireflies. */
  readonly map: Texture;
  /** x and z of the corner of the map, and how many metres it is across. */
  readonly area: Vector3;
  /** Whether there are any leaves, petals and fireflies on the map at all. */
  readonly any: readonly [leaves: boolean, petals: boolean, fireflies: boolean];
  /** Draws the map for this place. It reaches at least 28 m each way. */
  look(x: number, z: number): void;
}

/** Draws everything that is not a person: buildings, trees, props and vehicles. */
export interface Field {
  readonly object: Object3D;
  readonly drift: Drift;
  add(model: string, at: PlaceOptions): number;
  move(handle: number, at: PlaceOptions): void;
  remove(handle: number): void;
  /** Shows a building as far as it has been built, from 0 to 1. Only for a few at a time, because each needs a shape of its own until it is finished. */
  grow(handle: number, share: number): void;
  /** Plants a whole grove, which stays for good: `count` plants from the one with number `first` on, with six numbers each. They are which of `kinds`, x, y, z, heading and size. The first `tall` of them can be seen from kilometres away. */
  plant(kinds: readonly string[], data: Float32Array, first: number, count: number, tall: number): void;
  /** 0 is full day, 1 is full night. Lights up windows and lamps. */
  setNight(night: number): void;
  /** Snow on roofs, leaves in their colours, branches in the wind. */
  setClimate(climate: FieldClimate): void;
  update(dt: number): void;
  /** Choose the level of detail for this camera, whose picture is `pixels` tall. Called before each camera is drawn. In `daylight`, the sun is `towards` and its shadows are drawn within `reach` of the `middle`. Whatever is lost in the haze is left out. */
  prepare(camera: Camera, pixels?: number, daylight?: { middle: Vector3; towards: Vector3; reach: number; haze: number } | null): void;
  /** Makes every shape that could be needed, one at each step, so that none has to be made in the middle of a shot. */
  rehearse(): Iterable<void>;
  /** Takes the pictures that trees far away are drawn with, one tree at each step. Until it is done they are plain lumps. */
  photograph(renderer: WebGLRenderer): Iterable<void>;
}

export type Clip =
  | 'idle' | 'walk' | 'run' | 'sit' | 'sleep' | 'fish' | 'hammer' | 'chop' | 'mine' | 'cook'
  | 'talk' | 'argue' | 'wave' | 'cheer' | 'swing' | 'knocked-down' | 'float' | 'hang' | 'dance' | 'carry' | 'guard' | 'crouch'
  /** On both knees: hands together, a deep bow down to the ground, and up again. */
  | 'pray'
  /** Fighting with bare hands. src/shared/fighting.ts says who fights how, and src/engine/fight/moves.ts when each blow lands. */
  | FightClip
  /** At the forge: a blow on whatever lies on the anvil, which lands after 0.68 s. */
  | 'forge'
  /** At the forge: a glowing blade goes into the tub at their right hand. It is under water from 0.85 s to 2.2 s. */
  | 'quench'
  /** In the arena. `shoot` is with a bow, `cast` with a staff, and `dodge` is a roll forwards. */
  | 'shoot' | 'cast' | 'throw' | 'dodge' | 'panic'
  /** Bent over a crate with its lid at the height of the waist, heaving and tugging at it. */
  | 'unpack'
  /**
   * In the tomato fight. `slump` sits on the ground with the legs out, and `lob` throws from there: it leaves the hand after 0.42 s.
   * `scoop` picks things up with both hands, over and over, and `scrub` is a wash while standing in water.
   */
  | 'slump' | 'lob' | 'scoop' | 'scrub'
  /** With the crate tool: `carry` walks with it, `load` stands still and lowers and lifts it. */
  | 'load'
  /** Walking bent forward under a trade pack, with both hands on its straps. Speed 1 is 1.3 m/s. */
  | 'haul'
  /** Standing, with a bowl and spoon that come by themselves. */
  | 'eat'
  /** On a ride: `whee` has both hands up, `grip` holds on to the bar, `astride` is on a wooden horse. All of them sit on a seat 0.45 up. */
  | 'whee' | 'grip' | 'astride'
  /** Tiptoeing like a cartoon burglar. Speed 1 is 0.8 m/s. */
  | 'sneak'
  /** Bent-kneed little steps, made for the cardboard box. Speed 1 is 0.5 m/s. */
  | 'shuffle'
  /** Down on one knee with an arm held out, for the `glowberry` tool. */
  | 'offer'
  /** Bystanders at a street fight. `film` goes with the phone tool. */
  | 'film' | 'sob' | 'egg-on'
  /** After `knocked-down`: lie there for as long as needed, then `get-up` (once, 2.4 s). */
  | 'out-cold' | 'get-up'
  /**
   * Hide and seek. `count` covers the eyes and nods once a second. `sneeze` (once, 1.6 s) begins and ends in a crouch and
   * goes off at 1 s. `found` (once, 1.2 s) is a jump with fright, then slumped shoulders. `net` (once, 1 s) lands at 0.55 s.
   */
  | 'count' | 'sneeze' | 'found' | 'net'
  /** Statues: `STATUES` silly positions, a second each, with no way from one to the next. Hold it in the middle of one, at speed 0. */
  | 'statue'
  /**
   * On a skateboard, which has to be the tool: rolling along, with bent knees, with the arms folded, and about to fall off.
   * Then in the air: a hand on the board, arms and legs flung out, the board spinning under the feet, two somersaults backwards
   * (once, 2.6 s), and lying on one side as on a sofa.
   */
  | 'skate' | 'skate-low' | 'skate-cool' | 'skate-wobble' | 'skate-grab' | 'skate-spread' | 'skate-kick' | 'skate-flip' | 'skate-sofa'
  /** Down a hill: head over heels, and on the belly with the arms out in front. Speed 1 of both is 5 m/s. */
  | 'tumble' | 'slide'
  /** In the triathlon. `dive` (once, 0.9 s) is head first, and `crawl` is as deep in the water as `swim`, 2.6 m/s at speed 1. `pedal` and `no-hands` sit on a bicycle, and `push-bike` runs with one on their left. */
  | 'dive' | 'crawl' | 'pedal' | 'no-hands' | 'push-bike'
  /**
   * On thin ice. `swim` is a doggy paddle for someone whose feet are 1.15 m under water, 1.6 m/s at speed 1. `wobble` is on
   * the edge of falling. `leap` (once, 0.8 s) stays in place and ends in a crouch. `cling` hangs with the arms on an edge
   * 1.25 m above the feet and 0.35 m in front of them. `haul-out` (once, 1.4 s) climbs out from there. It ends as `crouch`
   * begins, 1.25 m higher and 0.7 m farther forward: move the person there and play `crouch` without a fade.
   */
  | 'swim' | 'wobble' | 'shiver' | 'leap' | 'cling' | 'haul-out'
  /**
   * Musical chairs. `strut` is a bouncy march, 1.3 m/s at speed 1. `plop` (once, 0.6 s) hops from 0.3 m in front of the seat
   * onto it, lands at 0.3 s and ends as `sit` begins, with the same origin as `sit`. `bumped` (once, 1.2 s) stumbles off to
   * their own left and looks round. It stays in place: move the person about a metre during the first 0.7 s.
   */
  | 'strut' | 'plop' | 'bumped'
  /**
   * Tug of war, facing the other side, with a rope 0.92 m up and 0.34 m to their right, or to their left. `heave` leans back into
   * it once every 1.6 s, hardest at 0.8 s. `skid` is being pulled along with the heels dug in.
   */
  | 'heave' | 'heave-left' | 'skid' | 'skid-left'
  /**
   * Medics. `tend` kneels and works on something 0.45 m ahead. `bear` (1.5 m/s at speed 1) and `bear-run` (3.3 m/s) hold the
   * poles of a stretcher at the hips, 0.27 m to either side. `limp` is out cold like `out-cold`, but lies as narrow as a stretcher.
   */
  | 'tend' | 'bear' | 'bear-run' | 'limp'
  /**
   * Paintball, with the paint gun tool. `aim` stands with the gun at the shoulder, `fire` (once, 0.34 s) is its kick and begins and
   * ends as `aim`. `hands-up` walks off the field with both arms up, 2.3 m/s at speed 1.
   */
  | 'aim' | 'fire' | 'hands-up'
  /**
   * The cook-off. `dice` chops at a table 0.82 m high in front of them. `serve` runs with a dish held high, 3.3 m/s at speed 1, and
   * `present` holds one out with both hands. The knife and the dish come by themselves.
   */
  | 'dice' | 'serve' | 'present'
  /** Both arms up towards something floating overhead. For showing off a find. */
  | 'show-off';

export interface FigureLook {
  appearance: Appearance;
  gear: Gear;
  /** In a cook's apron, and a tall hat in the colour of `topColor`, instead of any hat of their own. */
  crew?: boolean;
  /** The trade pack on their back, over whatever they wear there. */
  pack?: GoodsId | 'blanket' | null;
  /** A weapon that is put away where it can be seen, on the hip or the back. See SLUNG in items.ts. */
  slung?: ItemId | null;
  /** Something the activity puts in their hands, shown instead of the held item. The medic's bag hangs from the shoulder and leaves the hands free. */
  tool?: 'fishing-rod' | 'crate' | 'phone' | 'cardboard-box' | 'glowberry' | 'medic-bag' | 'paint-gun' | 'paint-splat' | 'skateboard' | null;
  /** The colour of the paint on them, for `paint-splat`, and of a skateboard. */
  paint?: string;
}

/** The part of a picture that has to stay clear. Sideways and up are given as tangents, seen from the camera. */
export interface Clearing {
  /** Its middle, and how far it goes to either side, and up and down. */
  x: number; y: number; rx: number; ry: number;
  /** Metres in front of the camera up to which nobody may stand. 0 leaves everybody where they are. */
  to: number;
}

/** Draws all the people, from a handful to thousands. */
export interface Crowd {
  readonly object: Object3D;
  add(look: FigureLook): number;
  remove(i: number): void;
  setLook(i: number, look: FigureLook): void;
  /** `tilt` is how far they lean over in all, up to upside down, and `tips` which way, measured from their front. */
  setTransform(i: number, x: number, y: number, z: number, yaw: number, tilt?: number, tips?: number): void;
  setVisible(i: number, visible: boolean): void;
  /**
   * Speed 1 is normal. For walk, speed 1 matches 1.5 m/s. Playing the current clip again does nothing.
   * Looping clips start anywhere, so that crowds don't move in step. Pass `from`, in seconds, when the timing matters.
   */
  play(i: number, clip: Clip, options?: { fade?: number; speed?: number; from?: number }): void;
  /** How much higher than on an ordinary body the top of their head is just now, in metres. Below 0 for short people. */
  taller(i: number): number;
  /** The clip someone is in, and how many seconds they have played of it. Looping clips keep counting. For sounds. */
  playing(i: number): { clip: Clip; time: number } | null;
  /** Flashes someone white, 0 to 1, as when a blow lands. */
  setFlash(i: number, flash: number): void;
  /** How much of someone has come apart into nothing, 0 to 1. Takes the place of the flash for as long as it lasts. */
  setGone(i: number, share: number): void;
  /** What stains are made of, for everybody: 0 is tomato, 1 water and 2 snow. */
  setSplat(kind: number): void;
  /** How much of that is on someone, 0 to 1. */
  setStain(i: number, stain: number): void;
  /** How much of someone has turned to stone, 0 to 1, from the feet up. */
  setStone(i: number, stone: number): void;
  update(dt: number): void;
  /** Whoever stands in the clearing isn't drawn for this camera. */
  prepare(camera: Camera, pixels?: number, clearing?: Clearing): void;
  /** As in Field. */
  rehearse(): Iterable<void>;
}

export interface Models {
  field: Field;
  crowd: Crowd;
  animals: Animals;
  /** One item by itself, standing up with its best side to the front. It is a new object each time, so keep it for reuse. */
  item(id: ItemId): Object3D;
}

export type AnimalKind = 'cat' | 'dog' | 'chicken' | 'chick' | 'duck' | 'duckling' | 'pigeon' | 'gull'
  | 'bull' | 'cow' | 'sheep' | MobKind;
/** `play` is what each kind does for fun: a cat washes, a dog wags and barks, a bird shakes its feathers. A bull butts whoever is in front of it, and mobs butt, beg or rear. The last three are for mob battles: waiting for a turn, taking a blow, and lying there with nothing left to give. */
export type AnimalClip = 'idle' | 'walk' | 'run' | 'sit' | 'sleep' | 'eat' | 'play' | 'fly' | 'glide' | 'swim' | 'guard' | 'flinch' | 'faint';

/** Draws the town's animals. */
export interface Animals {
  readonly object: Object3D;
  /** The seed picks the coat. */
  add(kind: AnimalKind, seed: number): number;
  setTransform(i: number, x: number, y: number, z: number, yaw: number): void;
  /** 1 is its own size, 0 nothing at all. */
  setSize(i: number, size: number): void;
  /** One that is out of sight costs nothing, and can come back later. */
  setVisible(i: number, visible: boolean): void;
  /** For walk and run, speed 1 matches the speeds in ANIMALS in src/models/catalogue.ts. */
  play(i: number, clip: AnimalClip, options?: { fade?: number; speed?: number }): void;
  setNight(night: number): void;
  update(dt: number): void;
  prepare(camera: Camera, pixels?: number): void;
  /** As in Field, for the animals that there are. */
  rehearse(): Iterable<void>;
}

/** Stirring lifts its head within 1.5 seconds and then holds still, listening. All the others go on until the next. */
export type GuardDogClip = 'asleep' | 'stirring' | 'awake' | 'barking';

/** The giant dog on a chain that guards the scrapyard. It lies, sits and leaps on one spot, facing its yaw. */
export interface GuardDog {
  readonly object: Object3D;
  /** The chain runs to the stake: a place in the world, or left out for one behind the dog, on its left. A metre or more to one side keeps the chain clear of its hips. It is as long as the leap needs. */
  setTransform(x: number, y: number, z: number, yaw: number, stake?: { x: number; y: number; z: number }): void;
  play(clip: GuardDogClip): void;
  /** Turns its head while awake or barking: radians from straight ahead, to its left if above 0. It turns there smoothly. */
  look(angle: number): void;
  setNight(night: number): void;
  update(dt: number): void;
  prepare(camera?: Camera): void;
}

/** src/models/index.ts exports a function of this type, called createModels. */
export type CreateModels = () => Promise<Models>;
