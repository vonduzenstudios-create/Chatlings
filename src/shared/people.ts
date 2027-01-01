import type { FaithId } from './faiths';
import type { FightStyle } from './fighting';
import type { Gear, ItemId, Slot } from './items';
import type { Materials } from './materials';
import type { Mob } from './mobs';
import type { Pack } from './packs';
import type { Tools } from './tools';

export const SKILLS = [
  'Self-defense', 'Weapons', 'Toughness', 'Fishing', 'Woodcutting', 'Mining',
  'Cooking', 'Smithing', 'Building', 'Tinkering', 'Charm', 'Stealth', 'Healing', 'Luck', 'Hauling', 'Sailing', 'Running', 'Taming', 'Exploring',
] as const;
export type Skill = (typeof SKILLS)[number];

/** For the first three places in an event, best first. */
export const MEDALS = ['gold', 'silver', 'bronze'] as const;
export type Medal = (typeof MEDALS)[number];
/** How many someone has won of each. */
export type Medals = Record<Medal, number>;

/** What a character is busy with. */
export type Activity = 'fish' | 'train' | 'mine' | 'chop' | 'work' | 'home' | 'bank' | 'hangout' | 'sneak' | 'cook' | 'eat' | 'tame' | 'pack' | 'sail' | 'ship' | 'run' | 'heal' | 'smith' | 'shop' | 'build' | 'ride' | 'skate' | 'explore' | 'pray';

/** Which skills an activity teaches. At pace 1, a minute of it counts as a full minute of practice. */
export const TEACHES: Record<Activity, { skill: Skill; pace: number }[]> = {
  fish: [{ skill: 'Fishing', pace: 1 }],
  train: [{ skill: 'Self-defense', pace: 1 }, { skill: 'Toughness', pace: 0.5 }],
  mine: [{ skill: 'Mining', pace: 1 }, { skill: 'Toughness', pace: 0.25 }],
  chop: [{ skill: 'Woodcutting', pace: 1 }],
  work: [],
  home: [],
  bank: [],
  hangout: [],
  cook: [{ skill: 'Cooking', pace: 1 }],
  eat: [],
  sneak: [{ skill: 'Stealth', pace: 1 }],
  tame: [{ skill: 'Taming', pace: 1 }],
  /** Also on the road, for as long as they have a pack on their back. */
  pack: [{ skill: 'Hauling', pace: 1 }, { skill: 'Toughness', pace: 0.25 }],
  /** Also at sea. In the harbour they pick things up from the old hands. */
  sail: [{ skill: 'Sailing', pace: 1 }],
  ship: [{ skill: 'Building', pace: 1 }],
  run: [{ skill: 'Running', pace: 1 }, { skill: 'Toughness', pace: 0.25 }],
  heal: [{ skill: 'Healing', pace: 1 }],
  smith: [{ skill: 'Smithing', pace: 1 }],
  shop: [],
  build: [{ skill: 'Building', pace: 1 }],
  /** Purely for fun. */
  ride: [],
  skate: [],
  /** What a faith is good for is still to be decided. */
  pray: [],
  /** Also out there, until they are home again. */
  explore: [{ skill: 'Exploring', pace: 1 }],
};

/** Each scale runs from -100 to 100. Habits move them; nobody sets them directly. */
export interface Temperament { bold: number; patient: number; kind: number; sociable: number }

/**
 * How a character looks, apart from the items they wear. Players can change all of it, at any time.
 * Skin and the names ending in Color are colours such as "#c68a5c"; the rest are ids. LOOKS in models/people/looks.ts lists them.
 */
export interface Appearance {
  body: string; build: string; height: string;
  /** A whole head: face, hair, glasses and beard in one. */
  head: string;
  skin: string; hairColor: string;
  /** Their own plain clothes. */
  topColor: string; legsColor: string;
}

/** Everything about one character that others may show, as plain JSON. */
export interface CharacterProfile {
  /** The character's own id. Never changes. */
  id: number;
  /** The viewer's id in chat, or null for a computer-run resident. */
  userId: string | null;
  name: string;
  /** Seconds since birth, in game time. */
  age: number;
  appearance: Appearance;
  gear: Gear;
  owned: ItemId[];
  /** Carried on them. The winner of a street fight may get some of these. */
  coins: number;
  /** Safe in the bank. */
  banked: number;
  /** What they have gathered and not used up. Nobody can take it from them. */
  materials: Materials;
  /** The animals they have won over, in the order that they did. */
  mobs: Mob[];
  /** The trade pack they have tied up and not delivered yet. */
  pack: Pack | null;
  /** Made by smiths, for gathering faster. */
  tools: Tools;
  /** Who made the things they own that came from the forge, by name. */
  makers: Partial<Record<ItemId, string>>;
  temperament: Temperament;
  /** Their overall level, and the experience they have towards the next one, out of what it takes. */
  level: number;
  xp: { have: number; need: number };
  /** Every skill, in the order of SKILLS. `progress` is 0 to 1 towards the next level. */
  skills: { skill: Skill; level: number; progress: number }[];
  /** From their last meal: how much faster they learn (0.1 is a tenth) and for how many more seconds. Null when it has worn off. */
  fed: { boost: number; left: number } | null;
  /** What they believe in, and how often they have prayed to it. Null until they have been to a shrine. */
  faith: { id: FaithId; prayers: number } | null;
  activity: Activity;
  /** Reads on from their name: "is fishing off the pier". */
  now: string;
  asleep: boolean;
  /** Seconds until they go home to sleep if their viewer stays silent. Null for residents and sleepers. */
  sleepsIn: number | null;
  /** Latest first. `ago` is in seconds. `text` reads on from their name. */
  diary: { ago: number; text: string }[];
  friends: string[];
  rivals: string[];
  /** Best place in an arena match. Null until they have been in one. */
  bestArenaFinish: number | null;
  medals: Medals;
  /** How they fight without a weapon. It comes from what they do all day. */
  fights: FightStyle;
}

export type EquipResult = { ok: true } | { ok: false; reason: 'no-such-character' | 'not-owned' | 'wrong-slot' };
export type RestyleResult = { ok: true } | { ok: false; reason: 'no-such-character' | 'no-such-look' };

/** What the website may ask of the running town. */
export interface TownApi {
  profile(id: number): CharacterProfile | null;
  /** Look a character up by the viewer's chat id. */
  profileOfUser(userId: string): CharacterProfile | null;
  /** Put an owned item on, or pass null to take the slot's item off. The character changes in the world at once. */
  equip(id: number, slot: Slot, item: ItemId | null): EquipResult;
  /** Change one part of someone's look. Free, and open to everyone. The character changes in the world at once. */
  restyle(id: number, part: keyof Appearance, value: string): RestyleResult;
  /** Ids of the characters each camera is showing now. */
  onScreen(): { main: number[]; alt: number[] };
}
