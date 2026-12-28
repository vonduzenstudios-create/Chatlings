import type { Gear, ItemId, Slot } from './items';

export const SKILLS = [
  'Self-defense', 'Weapons', 'Toughness', 'Fishing', 'Woodcutting', 'Mining',
  'Cooking', 'Building', 'Tinkering', 'Charm', 'Stealth', 'Luck',
] as const;
export type Skill = (typeof SKILLS)[number];
export const MAX_SKILL = 1000;

/** Active minutes needed to go from one level to the next: one minute, plus a little more each time. */
export const minutesForNext = (level: number) => 1 + level / 25;

/** What a character is busy with. */
export type Activity = 'fish' | 'train' | 'work' | 'home' | 'hangout';

/** Which skills an activity teaches. At pace 1, a minute of it counts as a full minute of practice. */
export const TEACHES: Record<Activity, { skill: Skill; pace: number }[]> = {
  fish: [{ skill: 'Fishing', pace: 1 }],
  train: [{ skill: 'Self-defense', pace: 1 }, { skill: 'Toughness', pace: 0.5 }],
  work: [],
  home: [],
  hangout: [],
};

/** Each scale runs from -100 to 100. Habits move them; nobody sets them directly. */
export interface Temperament { bold: number; patient: number; kind: number; sociable: number }

/** How a character was born. Hair is a style id from the models; the rest are colours such as "#c98e62". */
export interface Appearance { skin: string; hair: string; hairColor: string; topColor: string; legsColor: string }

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
  coins: number;
  temperament: Temperament;
  /** Every skill, in the order of SKILLS. `progress` is 0 to 1 towards the next level. */
  skills: { skill: Skill; level: number; progress: number }[];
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
  /** Best place in an arena match. Always null until the arena exists. */
  bestArenaFinish: number | null;
}

export type EquipResult = { ok: true } | { ok: false; reason: 'no-such-character' | 'not-owned' | 'wrong-slot' };

/** What the website may ask of the running town. */
export interface TownApi {
  profile(id: number): CharacterProfile | null;
  /** Look a character up by the viewer's chat id. */
  profileOfUser(userId: string): CharacterProfile | null;
  /** Put an owned item on, or pass null to take the slot's item off. The character changes in the world at once. */
  equip(id: number, slot: Slot, item: ItemId | null): EquipResult;
  /** Ids of the characters each camera is showing now. */
  onScreen(): { main: number[]; alt: number[] };
}
