import type { Activity, Appearance, FaithId, FightStyle, Gear, ItemId, Materials, Medal, Medals, Mob, Pack, Skill, Slot, Temperament, Tools, Vec3 } from '../../shared';
import type { Fighter } from '../arena/fighter';
import type { Role } from '../brawl/brawls';
import type { Care } from '../heal/clinic';
import type { Fallen } from '../heal/fallen';
import type { Cooking } from './cooking';
import type { Sailor } from '../sea/sailor';
import type { Work } from './smithing';
import type { Dress, Player } from '../games/game';
import type { Guest } from '../fair/fair';
import type { Visitor } from '../skate/park';
import type { Runner } from '../run/running';
import type { Sneaker } from '../sneak/sneaking';
import type { Summon } from '../taming/summons';
import type { Tamer } from '../taming/taming';
import type { RoutePoint } from './lanes';
import type { Ride } from './riders';
import type { Chatter } from './chatter';
import type { Spot } from './world';
import { settlementOfDoor } from './country';
import { onLaughIsland } from '../wilds/land';

export interface Social { kind: 'chat' | 'argue'; other: number; until: number; /** What a row is about. */ about?: string }

/** Something they found and have not shown off yet. It is theirs already, but they don't wear it before the show. */
export interface Find {
  item: ItemId;
  /** Reads on from their name: "found a top hat on the end of the line". */
  story: string;
  /** Won in an event, so the cameras should not miss it. */
  prize: boolean;
  /** What they won with it: a medal, and in which event. */
  medal?: { kind: Medal; event: string };
  /** Not before this game time. */
  after: number;
}

/** Someone holding up what they found, for everyone to see. */
export interface ShowOff {
  item: ItemId;
  /** Game times that it goes up, and that it is put on or away. */
  at: number;
  until: number;
  /** When they go back to what they were doing. If they put it on, everyone gets a look at them first. */
  over: number;
  /** Will they put it on? */
  wears: boolean;
  /** Where they step to for it, the way they face there, and the way they faced before. */
  x: number; z: number;
  facing: number;
  faced: number;
}

export interface Character {
  id: number;
  name: string;
  /** The viewer this character belongs to, or null for a computer-run resident. */
  userId: string | null;
  color: string | null;
  bornAt: number;
  appearance: Appearance;
  /** How often their player changed their look. */
  restyled: number;
  gear: Gear;
  owned: Set<ItemId>;
  /** Slots their viewer has dressed by hand. New finds no longer replace what is there. */
  chosen: Set<Slot>;
  temperament: Temperament;
  skills: Partial<Record<Skill, number>>;
  /** Active minutes put towards the next level of each skill. */
  progress: Partial<Record<Skill, number>>;
  /** All the experience they ever earned. `levelAt` says what level that is. Use `Sim.earn`. */
  xp: number;
  /** Carried on them. A street fight can cost them some of these. */
  coins: number;
  /** In the bank, where nobody can take them. */
  banked: number;
  /** Wood and the like that they gathered. Use `Sim.gather` and `Sim.spend`. */
  materials: Materials;
  /** Their trade pack. It is on their back while they are on the way with it, and otherwise waits at the trade post. */
  pack: Pack | null;
  /** What they are tying up at the trade post. */
  packing: Pack | null;
  /** The best tools they have, which make them gather faster. */
  tools: Tools;
  /** Which smith made what they own, for things that came from the forge. */
  makers: Partial<Record<ItemId, string>>;

  x: number; y: number; z: number;
  heading: number;
  /** How far to the right they like to walk, from 0 to 1. */
  habit: number;
  /** How far they have stepped aside from their route. */
  offX: number; offZ: number;
  /** Metres per second. It grows with Running: `Sim.hasten` works it out from the pace they were born with. */
  walkSpeed: number;
  stroll: number;
  /** Seconds they have walked in their life. Good for the legs, see `legsOf`. */
  walked: number;
  /** How they fight, as everybody can see. `Sim.settleStyle` works it out from what they do all day. */
  style: FightStyle;
  /** What the people around them make them do: a part of their normal speed, metres to the right of their route, and waiting behind someone. */
  pace: number;
  /** How many times faster than their normal walk they are going. */
  hurry: number;
  aside: number;
  queues: boolean;
  /** Metres to the level crossing on the way there, or infinity. */
  toTrack: number;
  /** When they next look where they are going. */
  looksAt: number;
  moving: boolean;

  activity: Activity;
  phase: 'going' | 'doing';
  /** True when a player asked for this, so they keep at it until told otherwise. */
  ordered: boolean;
  /** What a player's order was before they went to the bank or to bed. They go back to it afterwards. */
  resume: Activity | null;
  doingUntil: number;
  nextResult: number;
  /** The value of what they have put into the town's project, and which project that was. See Projects.built. */
  laid: number;
  laidFor: number;
  /** Part of a log cut so far, in work that no tree falls at the end of. */
  split: number;
  spot: Spot | null;
  /** Points still to walk through. The last one is the spot itself, or the front door. */
  route: RoutePoint[];
  /** The last path node passed, and where the base line of the walk is now. */
  lastNode: number;
  baseX: number; baseY: number; baseZ: number;
  /** The door of their house. While they are homeless, of the house they will move into. */
  home: number;
  /** Has no house, so they sleep by the campfire. Worked out again when the town starts, so it isn't saved. */
  homeless: boolean;
  inside: boolean;
  /** Waiting for a train or on one. */
  ride: Ride | null;
  /** In bed for the night, or on the way there. Has nothing to do with `asleep`, which is about a silent player. */
  abed: boolean;
  /** When they go to bed, or get up again. */
  turnAt: number;

  social: Social | null;
  socialReadyAt: number;
  /** Players fall asleep when they have been silent for long enough. */
  awakeUntil: number;
  asleep: boolean;
  /** How much they have said lately, for the cameras. */
  chat: Chatter;
  restedUntil: number;
  /** What is in their pan. */
  cooking: Cooking | null;
  /** What is on their anvil. */
  work: Work | null;
  /** What is on their plate: "Bram's trout pie". */
  meal: string;
  /** How much faster they learn after a meal, and until when. 0.1 is a tenth faster. */
  fed: number;
  fedUntil: number;
  /** Oldest first. The first one is on show while `show` is set. */
  finds: Find[];
  show: ShowOff | null;
  /** Celebrating something that just happened. */
  cheerUntil: number;
  /** What a game has left on them, such as mud. It isn't saved. */
  stained: (Dress & { until: number }) | null;
  /** Set while they are away in the arena. Their life in town waits, and the battle moves them. */
  arena: Fighter | null;
  /** Set while they take part in a game such as hide and seek, which moves them. */
  game: Player | null;
  /** Set while they are on a ship or ashore overseas. The voyage moves them. */
  voyage: Sailor | null;
  /** Best place in an arena match so far. */
  bestArenaFinish: number | null;
  medals: Medals;
  /** What they believe in, and how often they have prayed to it. Null until they have been to a shrine. */
  faith: FaithId | null;
  prayers: number;
  /** What they are on their way to pray to, which may be something new. It isn't saved. */
  calling: FaithId | null;
  /** Set while they are caught up in a street fight, as a fighter or a bystander. What they were doing waits, and the fight moves them. */
  brawl: Role | null;
  /** Set while they are at the scrapyard for its dog, which moves them about. */
  sneak: Sneaker | null;
  /** Set while they are in a glade for its creatures, which moves them about. */
  taming: Tamer | null;
  /** The animals they have won over, oldest first. */
  mobs: Mob[];
  /** The one that is out of its orb just now, and when it may be another one's turn. */
  summon: Summon | null;
  summonAt: number;
  /** Set while they train at the running track, which moves them round it. */
  run: Runner | null;
  /** Their fastest lap of the running track, in seconds. 0 until they have run one. */
  bestLap: number;
  /** Set while they are at Whirligig Pier for a ride, which moves them. */
  fun: Guest | null;
  /** Set while they are at the Deep End to skate, which moves them. */
  skating: Visitor | null;
  /** Set while they are on a rescue, as a medic or as the patient, which moves them. */
  care: Care | null;
  /** Set while they come back in front of the clinic, after they died in an event. */
  fallen: Fallen | null;
  fightsWon: number;
  mobWins: number;
  mobLosses: number;
  fightsLost: number;
  /** Latest last. Only players have one. */
  diary: { at: number; text: string; minor: boolean }[];
}

/** Out in the country, or on another island: too far from town to walk to anything that is about to start. */
export const isRemote = (c: Vec3) => c.x < -330 || c.x > 330 || c.z < -330 || onLaughIsland(c.x, c.z);
/** Taking part in an event, on the way back from it, or on a voyage, which moves them itself. Their life in town waits until they are back. */
export const isAway = (c: Character) => c.arena !== null || c.game !== null || c.voyage !== null || c.fallen !== null;
/** On a ride, or between it and the boards, so that whatever they are told to do has to wait. */
export const isAboard = ({ fun, skating }: Character) => (!!skating && skating.stage !== 'wait') || !!fun && (fun.stage === 'on' || fun.stage === 'riding' || fun.stage === 'off' || fun.stage === 'leaving');
/** Not out on the streets of the town, so nobody has to step aside for them. */
export const isGone = (c: Character) => c.inside || (c.arena !== null && c.arena.stage !== 'coming' && c.arena.stage !== 'waiting') || c.voyage !== null || isAboard(c) || (c.fallen !== null && !c.fallen.visible) || (c.game !== null && !(c.game.inTown && c.game.visible));

/** What the user ids of test players begin with. They come from the admin page, are never saved, and leave nothing behind in what the town keeps. */
export const TESTER = 'test:';
/** Residents who live in a small town or on a farm. They spend their days there, and leave the events to the people of the city. */
export const livesOut = (c: Pick<Character, 'userId' | 'home'>) => !c.userId && settlementOfDoor(c.home) !== null;
export const isTester = (c: Pick<Character, 'userId'>) => c.userId !== null && c.userId.startsWith(TESTER);
