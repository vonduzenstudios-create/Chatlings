/** Turns what the town knows into the words on the page. */
import {
  amountOf, aPack, COMMANDS, ITEMS, LANDS, material, MATERIAL_KINDS, MATERIALS, minutesForNext, payFor, SLOTS, TEACHES, TOOL_KINDS, toolBoost, toolName,
  type Appearance, type Clip, type CommandName, type FigureLook, type GoodsId, type ItemId, type MaterialId, type Materials, type Skill, type Slot, type Temperament,
} from '../../src/shared';
import { DYED_HAIR_COLORS, HAIR_COLORS, LOOKS, SHIRT_COLORS, SKIN_COLORS, TROUSER_COLORS } from '../../src/models/people/looks';
import type { CharacterView } from '../shared/api';

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const number = (n: number) => Math.floor(n).toLocaleString('en-US');
export const plural = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;

/** "19 days", "3 hours" */
export function span(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return plural(minutes, 'minute');
  if (minutes < 60 * 24) return plural(Math.floor(minutes / 60), 'hour');
  return plural(Math.floor(minutes / (60 * 24)), 'day');
}

export const born = (age: number) => (age < 60 ? 'Born just now' : `Born ${span(age)} ago`);

/** The town says "is fishing off the pier", to follow a name. A headline wants "Fishing off the pier". */
export const doing = (c: CharacterView) => (c.now.startsWith('is ') ? capital(c.now.slice(3)) : `${c.name} ${c.now}`);

/** How to show someone in 3D. On the way somewhere, and at quieter pastimes, they just stand about. */
export function pastime(c: CharacterView): { clip: Clip; tool: FigureLook['tool'] } {
  if (watching(c)) return { clip: 'cheer', tool: null };
  if (!c.asleep && c.now.startsWith('is fishing')) return { clip: 'fish', tool: 'fishing-rod' };
  if (!c.asleep && c.now.startsWith('is training')) return { clip: 'punch', tool: null };
  if (!c.asleep && c.now.startsWith('is cooking')) return { clip: 'cook', tool: null };
  if (!c.asleep && c.now.startsWith('is grinding medicine')) return { clip: 'cook', tool: null };
  if (!c.asleep && /^is (practising on a dummy|patching up|helping .* patch up)/.test(c.now)) return { clip: 'tend', tool: null };
  if (!c.asleep && c.now.startsWith('is mining')) return { clip: 'mine', tool: null };
  if (!c.asleep && c.now.startsWith('is forging')) return { clip: 'forge', tool: null };
  if (!c.asleep && c.now.startsWith('is building')) return { clip: 'hammer', tool: null };
  if (!c.asleep && c.now.includes('cardboard box')) return { clip: 'crouch', tool: 'cardboard-box' };
  if (!c.asleep && /^is (tiptoeing|sneaking)/.test(c.now)) return { clip: 'sneak', tool: null };
  if (!c.asleep && c.now.startsWith('is offering a glowberry')) return { clip: 'offer', tool: 'glowberry' };
  if (!c.asleep && c.now.startsWith('is creeping up')) return { clip: 'sneak', tool: 'glowberry' };
  if (!c.asleep && c.now.startsWith('is running')) return { clip: 'run', tool: null };
  return { clip: 'idle', tool: null };
}

/** Their player is away from chat, and they are in the stands of an event. */
export const watching = (c: CharacterView) => c.asleep && c.now.startsWith('is watching');

/** Gone to bed for the night, by themselves. */
export const inBed = (c: CharacterView) => c.now.startsWith('is asleep');

export function awakeLine(c: CharacterView, yours: boolean): string {
  if (watching(c)) return yours ? 'Any message you type in chat brings them back to town.' : 'They are back in town when their player types in chat.';
  if (c.asleep) return yours ? 'Any message you type in chat wakes them up.' : 'They wake up when their player types in chat.';
  if (inBed(c)) return `In bed until the morning, or until ${yours ? 'you type' : 'their player types'} in chat.`;
  if (c.sleepsIn === null) return '';
  const left = c.sleepsIn < 60 ? 'less than a minute' : plural(Math.floor(c.sleepsIn / 60), 'more minute');
  return `Awake for ${left} unless ${yours ? 'you chat' : 'their player chats'}.`;
}

export const SLOT_WORDS: Record<Slot, { tab: string; one: string; many: string; own: string }> = {
  hat: { tab: 'Hat', one: 'hat', many: 'hats', own: 'No hat' },
  top: { tab: 'Top', one: 'top', many: 'tops', own: 'Own top' },
  legs: { tab: 'Trousers', one: 'pair of trousers', many: 'pairs of trousers', own: 'Own trousers' },
  feet: { tab: 'Shoes', one: 'pair of shoes', many: 'pairs of shoes', own: 'Own shoes' },
  back: { tab: 'Back', one: 'thing for their back', many: 'things for their back', own: 'Nothing' },
  held: { tab: 'In hand', one: 'thing to hold', many: 'things to hold', own: 'Empty hands' },
};

const ALL_ITEMS = Object.keys(ITEMS) as ItemId[];
export const itemsFor = (slot: Slot) => ALL_ITEMS.filter((id) => ITEMS[id].slot === slot);
/** Slots with at least one item in the game. The rest would only be empty shelves. */
export const USED_SLOTS = SLOTS.filter((slot) => itemsFor(slot).length > 0);

export function changed(name: string, slot: Slot, item: ItemId | null): string {
  if (item) return `${name} ${slot === 'held' ? 'picked up' : 'put on'} the ${ITEMS[item].name}.`;
  return slot === 'top' || slot === 'legs' || slot === 'feet'
    ? `${name} changed back into their own ${{ top: 'top', legs: 'trousers', feet: 'shoes' }[slot]}.`
    : `${name} put it away.`;
}

type LookPart = keyof Appearance;

/** The shelves of the looks editor. `close` brings the camera to the face, and `off` takes away what would cover the change. */
export const LOOK_TABS: { name: string; parts: LookPart[]; close?: true; off?: Slot[]; hint?: string }[] = [
  { name: 'Head', parts: ['head', 'skin', 'hairColor'], close: true, off: ['hat'] },
  { name: 'Body', parts: ['body', 'build', 'height'] },
  { name: 'Own clothes', parts: ['topColor', 'legsColor'], off: ['top', 'legs', 'back'], hint: 'These show whenever nothing else is worn over them.' },
];

export const LOOK_WORDS: Record<LookPart, string> = {
  body: 'Shape', build: 'Build', height: 'Height', head: 'Head', skin: 'Skin', hairColor: 'Hair color', topColor: 'Top', legsColor: 'Trousers',
};

const colors = (part: LookPart, values: readonly string[], names: string[]) => values.map((value, i) => [`${part} ${value}`, names[i]!]);
/** Options whose id doesn't say it well enough. */
const OPTION_WORDS: Record<string, string> = {
  'body curvy': 'Curvy', 'body pear': 'Wide hips', 'body straight': 'Straight', 'body broad': 'Broad shoulders',
  'body gorilla': 'Gorilla arms', 'body all-legs': 'All legs', 'body no-legs': 'Hardly any legs',
  'height small': 'Very short', 'height towering': 'Very tall',
  'head quiff': 'Big jaw and quiff', 'head bun': 'Long nose and bun', 'head beard': 'Bald with a big beard', 'head curls': 'Big curls and gap teeth',
  'head tail': 'Long face and ponytail', 'head moustache': 'Big ears and moustache', 'head bob': 'Round cheeks and bob', 'head flat': 'Flat top and goatee',
  ...Object.fromEntries([
    ...colors('skin', SKIN_COLORS, ['Porcelain', 'Peach', 'Honey', 'Tan', 'Bronze', 'Brown', 'Deep brown']),
    ...colors('hairColor', [...HAIR_COLORS, ...DYED_HAIR_COLORS], ['Black', 'Dark brown', 'Brown', 'Light brown', 'Dark blond', 'Blond', 'Red', 'Gray', 'Silver', 'Pink', 'Blue', 'Green', 'Purple']),
    ...colors('topColor', SHIRT_COLORS, ['Red', 'Orange', 'Green', 'Teal', 'Blue', 'Purple', 'Pink', 'Cream', 'Slate', 'Lime']),
    ...colors('legsColor', TROUSER_COLORS, ['Navy', 'Brown', 'Charcoal', 'Khaki', 'Dark blue', 'Plum', 'Sand', 'Forest']),
  ]),
};
export const optionName = (part: LookPart, value: string) => OPTION_WORDS[`${part} ${value}`] ?? capital(value.replaceAll('-', ' '));
export const isColor = (part: LookPart) => LOOKS[part][0]!.startsWith('#');

export const restyled = (name: string, part: LookPart, value: string) => `${name} has a new look. ${LOOK_WORDS[part]}: ${optionName(part, value).toLowerCase()}.`;

const ALL_MATERIALS = Object.keys(MATERIALS) as MaterialId[];

/** "Wood": "12 pine logs", "3 oak logs". Says so when they can't hold any more of something. */
export function gathered(have: Materials): { kind: string; amounts: string[] }[] {
  return MATERIAL_KINDS.flatMap((kind) => {
    const amounts = ALL_MATERIALS.filter((id) => material(id).kind === kind && have[id]).map((id) => {
      const n = have[id]!;
      return n >= (material(id).most ?? Infinity) ? `${amountOf(id, n)} (full)` : amountOf(id, n);
    });
    return amounts.length ? [{ kind: capital(kind), amounts }] : [];
  });
}

const TOOL_WORK = { rod: 'fishing', axe: 'woodcutting', pick: 'mining' };

/** "Silver pickaxe by Fern", "15% faster mining", for each tool they have. */
export function toolLines({ tools }: CharacterView): { name: string; does: string }[] {
  return TOOL_KINDS.flatMap((kind) => {
    const t = tools[kind];
    return t ? [{ name: `${capital(`${t.fine ? 'masterwork ' : ''}${toolName(t)}`)} by ${t.maker}`, does: `${Math.round(toolBoost(t) * 100)}% faster ${TOOL_WORK[kind]}` }] : [];
  });
}

/** "About 40 minutes", "About 3 hours". */
export function timeLeft(minutes: number): string {
  if (minutes < 1) return 'Under a minute';
  return `About ${minutes < 90 ? plural(Math.ceil(minutes), 'minute') : plural(Math.round(minutes / 60), 'hour')}`;
}

export function commandFor(skill: Skill): string | null {
  for (const [name, info] of Object.entries(COMMANDS) as [CommandName, (typeof COMMANDS)[CommandName]][])
    if (info.ready && info.activity && TEACHES[info.activity].some((t) => t.skill === skill)) return `!${name}`;
  return null;
}

/** The trade pack on their back, while they are on the way with it. */
export const packShown = (c: CharacterView): GoodsId | null => (c.pack && !c.asleep && /^is (carrying|selling)/.test(c.now) ? c.pack.goods : null);

/** Where the pack they made is going, and what it fetches there on an ordinary day. */
export function packLine({ pack }: CharacterView): string | null {
  if (!pack) return null;
  return `${capital(aPack(pack.goods))} for ${LANDS[pack.to].name}, worth about ${plural(payFor(pack, pack.to), 'coin')} there.`;
}

/** What a meal does for them. */
export function mealLine({ fed }: CharacterView): string | null {
  if (!fed) return null;
  const left = fed.left < 60 ? 'less than a minute' : plural(Math.floor(fed.left / 60), 'more minute');
  return `Well fed: learns every skill ${Math.round(fed.boost * 100)}% faster for ${left}.`;
}

/** Minutes until the next point if they carry on, or null when they are not practicing this. */
export function minutesLeft(c: CharacterView, skill: Skill, level: number, progress: number): number | null {
  const pace = c.asleep ? undefined : TEACHES[c.activity].find((t) => t.skill === skill)?.pace;
  return pace ? ((1 - progress) * minutesForNext(level)) / (pace * (1 + (c.fed?.boost ?? 0))) : null;
}

export interface Trait {
  key: keyof Temperament;
  low: string;
  high: string;
  /** True of how the town treats people at each end, so keep these in step with the simulation. */
  lowSays: string;
  highSays: string;
}

export const TRAITS: Trait[] = [
  { key: 'bold', low: 'Careful', high: 'Bold', lowSays: 'Walks away from most fights.', highSays: 'Rarely walks away from a fight.' },
  { key: 'patient', low: 'Restless', high: 'Patient', lowSays: 'Gets bored waiting for fish.', highSays: 'Drifts back to the water whenever there is nothing else to do.' },
  { key: 'kind', low: 'Ruthless', high: 'Kind', lowSays: 'Arguments tend to end in a scuffle.', highSays: 'Hard to start an argument with.' },
  { key: 'sociable', low: 'Solitary', high: 'Sociable', lowSays: 'Prefers the quiet end of the beach.', highSays: 'Never far from the square or the tavern.' },
];

/** The one or two strongest sides of someone, in plain sentences. */
export function portrait(t: Temperament): string {
  const strong = TRAITS.map((trait) => ({ trait, value: t[trait.key] }))
    .filter(({ value }) => Math.abs(value) >= 40)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 2);
  if (strong.length === 0) return 'Too early to tell. How they spend their days decides who they turn into.';
  return strong.map(({ trait, value }) => (value > 0 ? trait.highSays : trait.lowSays)).join(' ');
}

export interface Entry {
  /** Seconds since it happened, or since the latest of several. */
  ago: number;
  text: string;
}

/** Lines about the same work that follow each other, on their way to becoming one. */
interface Run {
  /** False when this line is about something else. */
  add(text: string): boolean;
  text(): string;
}

function fishing(): Run {
  let count = 0, best = '', most = 0;
  return {
    add(text) {
      const [, fish, pounds] = /^caught an? (.+), ([\d.]+) lb$/.exec(text) ?? [];
      if (!fish) return false;
      if (count++ === 0 || Number(pounds) > most) [best, most] = [fish, Number(pounds)];
      return true;
    },
    text: () => `caught ${count} fish. Biggest: ${best}, ${most.toFixed(1)} lb`,
  };
}

/** For woodcutters and miners, who write down every haul. */
function gathering(verb: 'cut' | 'dug up'): Run {
  const total = new Map<MaterialId, number>();
  return {
    add(text) {
      if (!text.startsWith(`${verb} `)) return false;
      const [, n, name] = /^([\d,]+) (.+)$/.exec(text.slice(verb.length + 1)) ?? [];
      if (!n) return false;
      const id = ALL_MATERIALS.find((m) => material(m).name === name || material(m).one === name);
      if (!id) return false;
      total.set(id, (total.get(id) ?? 0) + Number(n.replaceAll(',', '')));
      return true;
    },
    text: () => `${verb} ${[...total].map(([id, n]) => amountOf(id, n)).join(', ')}`,
  };
}

function cooking(): Run {
  let cooked = 0, burned = 0;
  const guests = new Set<string>();
  return {
    add(text) {
      // Perfect dishes are rare enough to stand on their own.
      if (/^cooked (?!a perfect )/.test(text)) cooked++;
      else if (/^burned /.test(text)) burned++;
      else {
        const guest = /^fed (\S+(?: \d+)?) /.exec(text)?.[1];
        if (!guest) return false;
        guests.add(guest);
      }
      return true;
    },
    text() {
      const did = [
        ...(cooked ? [`cooked ${plural(cooked, 'dish', 'dishes')}`] : []),
        ...(burned ? [cooked ? `burned ${number(burned)}` : `burned ${plural(burned, 'dish', 'dishes')}`] : []),
      ].join(' and ');
      const fed = guests.size ? `fed ${names([...guests], 3)}` : '';
      return did && fed ? `${did}. ${capital(fed)}` : did || fed;
    },
  };
}

function smithing(): Run {
  let forged = 0, cracked = 0, sold = 0, arena = 0;
  return {
    add(text) {
      // Masterworks are rare enough to stand on their own, and so is everything that smiths keep.
      if (/^forged (?!a masterwork ).+ for the (shop|arena)$/.test(text)) { forged++; if (text.endsWith('arena')) arena++; }
      else if (/^hammered out /.test(text)) forged++;
      else if (/^cracked .+ on the anvil$/.test(text)) cracked++;
      else if (/^sold .+ to /.test(text)) sold++;
      else return false;
      return true;
    },
    text() {
      const did = [
        ...(forged ? [`forged ${plural(forged, 'piece')}${arena ? `, ${number(arena)} for the arena` : ''}`] : []),
        ...(cracked ? [`cracked ${forged ? number(cracked) : plural(cracked, 'piece')}`] : []),
        ...(sold ? [`sold ${forged || cracked ? number(sold) : plural(sold, 'piece')}`] : []),
      ];
      return did.length > 1 ? `${did.slice(0, -1).join(', ')} and ${did.at(-1)}` : did[0];
    },
  };
}

/** A morning at the same work fills a diary with near-identical lines, so those in a row become one. */
export function foldDiary(diary: Entry[]): Entry[] {
  const out: Entry[] = [];
  let open: { run: Run; first: Entry; count: number } | null = null;
  const close = () => {
    if (open) out.push(open.count === 1 ? open.first : { ago: open.first.ago, text: open.run.text() });
    open = null;
  };
  for (const { ago, text } of diary) {
    if (open?.run.add(text)) {
      open.count++;
      continue;
    }
    close();
    const run = [fishing(), cooking(), smithing(), gathering('cut'), gathering('dug up')].find((r) => r.add(text));
    if (run) open = { run, first: { ago, text }, count: 1 };
    else out.push({ ago, text });
  }
  close();
  return out;
}

export function names(list: string[], most = 6): string {
  const shown = list.slice(0, most);
  const rest = list.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.join(', ');
}
