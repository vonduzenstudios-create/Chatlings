import { GOODS, isFaith, isMobKind, ITEMS, LANDS, MATERIALS, MAX_SKILL, MEDALS, SKILLS, SLOTS, TOOL_KINDS, isToolMetal, type Activity, type Appearance, type FaithId, type ItemId, type MaterialId, type Materials, type Medals, type Mob, type Pack, type Skill, type Slot, type Temperament, type Tools } from '../../shared';
import { headLike, LOOKS } from '../../models/people/looks';
import type { SavedFleet } from '../sea/sea';
import type { Character } from './character';
import type { SavedProjects } from './projects';
import { fromOldPace } from './skills';
import { gearAfter } from './loot';
import type { SavedForge } from './smithing';

/**
 * What is kept of a character while the town is off. Times count from when the town first opened, over all its runs,
 * so that nothing changes in the save of someone who is fast asleep.
 */
export interface SavedCharacter {
  name: string;
  color: string | null;
  bornAt: number;
  appearance: Partial<Appearance>;
  gear: Partial<Record<Slot, ItemId | null>>;
  owned: ItemId[];
  chosen: Slot[];
  temperament: Temperament;
  skills: Partial<Record<Skill, number>>;
  progress: Partial<Record<Skill, number>>;
  numbers: Partial<Record<PlainNumber, number>>;
  materials: Materials;
  pack?: Pack | null;
  tools: Tools;
  makers: Partial<Record<ItemId, string>>;
  bestArenaFinish: number | null;
  medals: Medals;
  /** Missing from before there were shrines. */
  faith?: FaithId | null;
  mobs?: Mob[];
  /** Their last meal, if it still does them good. */
  fed?: { boost: number; until: number };
  home: number;
  activity: Activity;
  ordered: boolean;
  awakeUntil: number;
  asleep: boolean;
  diary: { at: number; text: string; minor: boolean }[];
  /** `NEW_PACE`, or missing from before skills and levels took longer. */
  pace?: number;
  /** How they feel about others, by the key of the other's save. */
  bonds: Record<string, number>;
}

/**
 * What is kept of the town itself, next to its people. Everything but the age may be missing, because the town was saved before
 * there was such a thing. Give each new part a key of its own, and fill it in `Sim.saveTown` and `Sim.restoreTown`.
 */
export interface SavedTown {
  /** Seconds that the town has been open, over all its runs. */
  age: number;
  /** The ships in the harbour, and the one that is being built. */
  fleet?: SavedFleet;
  /** What smiths made that nobody has bought or fought with yet. */
  forge?: SavedForge;
  /** What the town has built together, and how far it is with the next thing. */
  projects?: SavedProjects;
}

/** Numbers that are saved as they are. Add a new one here; whoever was saved without it keeps the number they were made with. */
const PLAIN_NUMBERS = ['xp', 'coins', 'banked', 'fightsWon', 'fightsLost', 'mobWins', 'mobLosses', 'bestLap', 'laid', 'laidFor', 'walked', 'prayers'] as const satisfies readonly (keyof Character)[];
type PlainNumber = (typeof PLAIN_NUMBERS)[number];

const ACTIVITIES: Record<Activity, true> = { fish: true, train: true, mine: true, chop: true, work: true, home: true, bank: true, hangout: true, sneak: true, tame: true, cook: true, eat: true, pack: true, sail: true, ship: true, run: true, heal: true, smith: true, shop: true, build: true, ride: true, skate: true, explore: true, pray: true };

/** Marks saves from since skills and levels take much longer. Whoever was saved before that is moved over to it. */
const NEW_PACE = 2;

/** Residents have no account, but there is only one of each name. */
export const keyOf = (c: Pick<Character, 'userId' | 'name'>) => c.userId ?? `resident:${c.name}`;

const round = (n: number, digits = 0) => Math.round(n * 10 ** digits) / 10 ** digits;
const rounded = <K extends string>(numbers: Partial<Record<K, number>>, digits: number) =>
  Object.fromEntries(Object.entries<number>(numbers as Record<K, number>).map(([k, n]) => [k, round(n, digits)])) as Record<K, number>;
/** The database refuses text with half a character in it, and one such name would hold up everybody's save. */
export const whole = (text: string) => text.replace(/\0|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');

/** `opened` is when the town first opened, on the town's present clock: 0 or before. */
export function pack(c: Character, opened: number, now: number, bonds: Record<string, number>): SavedCharacter {
  return {
    name: whole(c.name), color: c.color, bornAt: round(c.bornAt - opened),
    appearance: { ...c.appearance }, gear: gearAfter(c), owned: [...c.owned], chosen: [...c.chosen],
    temperament: rounded(c.temperament, 1), skills: { ...c.skills }, progress: rounded(c.progress, 3),
    numbers: Object.fromEntries(PLAIN_NUMBERS.map((k) => [k, c[k]])),
    materials: { ...c.materials }, pack: c.pack && { ...c.pack },
    tools: Object.fromEntries(Object.entries(c.tools).map(([kind, t]) => [kind, { ...t, maker: whole(t.maker) }])),
    makers: Object.fromEntries(Object.entries(c.makers).map(([id, name]) => [id, whole(name)])),
    bestArenaFinish: c.bestArenaFinish, medals: { ...c.medals }, faith: c.faith, home: c.home,
    mobs: c.mobs.map((p) => ({ ...p })),
    // Whoever is in bed, at a meal, at the shop, on a ride, on a skateboard or at prayer is saved as busy with what they will go back to. The counter is empty when the town opens again.
    ...(c.activity === 'eat' || c.activity === 'shop' || c.activity === 'ride' || c.activity === 'skate' || c.activity === 'pray' ? { activity: c.resume ?? 'hangout', ordered: c.resume !== null }
      : { activity: (c.abed && c.resume) || c.activity, ordered: c.ordered || (c.abed && c.resume !== null) }),
    // Residents never sleep, so theirs only counts up.
    fed: c.fedUntil > now ? { boost: round(c.fed, 3), until: round(c.fedUntil - opened) } : undefined,
    awakeUntil: c.userId ? round(c.awakeUntil - opened) : 0, asleep: c.asleep,
    diary: c.diary.map((d) => ({ at: round(d.at - opened), text: whole(d.text), minor: d.minor })),
    pace: NEW_PACE, bonds,
  };
}

/** Puts a save back into a freshly made character. Whatever is missing or no longer exists in the game stays as they were made. */
export function unpack(c: Character, saved: Partial<SavedCharacter>, opened: number) {
  const number = (n: unknown, otherwise: number, min = -Infinity, max = Infinity) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : otherwise);
  c.name = saved.name || c.name;
  c.color = saved.color ?? null;
  c.bornAt = number(saved.bornAt, c.bornAt - opened) + opened;

  for (const part of Object.keys(LOOKS) as (keyof Appearance)[]) {
    const value = saved.appearance?.[part];
    if (value && LOOKS[part].includes(value)) c.appearance[part] = value;
  }
  // Saved before 2026-12-30, when hair and beards were chosen by themselves.
  if (saved.appearance && !saved.appearance.head) c.appearance.head = headLike(saved.appearance as { hair?: string; beard?: string });
  c.owned = new Set(saved.owned?.filter((id) => Object.hasOwn(ITEMS, id)));
  c.chosen = new Set(saved.chosen?.filter((slot) => SLOTS.includes(slot)));
  for (const slot of SLOTS) {
    const id = saved.gear?.[slot];
    c.gear[slot] = id && c.owned.has(id) && ITEMS[id].slot === slot ? id : null;
  }

  for (const trait of Object.keys(c.temperament) as (keyof Temperament)[]) c.temperament[trait] = number(saved.temperament?.[trait], c.temperament[trait], -100, 100);
  c.skills = {};
  c.progress = {};
  for (const s of SKILLS) {
    if (saved.skills?.[s] === undefined && saved.progress?.[s] === undefined) continue;
    c.skills[s] = Math.floor(number(saved.skills?.[s], 0, 0, MAX_SKILL));
    c.progress[s] = number(saved.progress?.[s], 0, 0);
  }
  for (const k of PLAIN_NUMBERS) c[k] = number(saved.numbers?.[k], k === 'xp' ? 0 : c[k]);
  if (saved.pace !== NEW_PACE) fromOldPace(c, saved.numbers?.xp);
  c.materials = {};
  for (const id of Object.keys(MATERIALS) as MaterialId[]) {
    const n = Math.floor(number(saved.materials?.[id], 0, 0));
    if (n) c.materials[id] = n;
  }
  const p = saved.pack;
  c.pack = p && Object.hasOwn(GOODS, p.goods) && Object.hasOwn(LANDS, p.to) ? { goods: p.goods, value: number(p.value, 0, 0), to: p.to } : null;
  c.tools = {};
  for (const kind of TOOL_KINDS) {
    const t = saved.tools?.[kind];
    if (t && isToolMetal(t.metal)) c.tools[kind] = { kind, metal: t.metal, fine: t.fine === true, maker: String(t.maker ?? '') };
  }
  c.makers = Object.fromEntries(Object.entries(saved.makers ?? {}).filter(([id, name]) => c.owned.has(id as ItemId) && typeof name === 'string'));
  c.bestArenaFinish = saved.bestArenaFinish ?? null;
  [c.fed, c.fedUntil] = [number(saved.fed?.boost, 0, 0, 1), number(saved.fed?.until, -Infinity) + opened];
  for (const m of MEDALS) c.medals[m] = Math.floor(number(saved.medals?.[m], 0, 0));
  // Residents who were saved before there were shrines keep the faith they were made with.
  if (saved.faith !== undefined || c.userId) c.faith = isFaith(saved.faith) ? saved.faith : null;
  c.mobs = [];
  for (const { kind, name, look } of saved.mobs ?? []) if (isMobKind(kind) && !c.mobs.some((p) => p.kind === kind)) c.mobs.push({ kind, name: name || 'Biscuit', look: Math.floor(number(look, 0, 0)) });
  c.home = number(saved.home, c.home);
  c.awakeUntil = number(saved.awakeUntil, c.awakeUntil - opened) + opened;
  c.asleep = c.userId !== null && saved.asleep === true;
  c.diary = (saved.diary ?? []).map((d) => ({ at: d.at + opened, text: d.text, minor: d.minor }));
  return { activity: saved.activity && ACTIVITIES[saved.activity] ? saved.activity : 'hangout', ordered: saved.ordered === true };
}
