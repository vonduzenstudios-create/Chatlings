import {
  GRADES, isToolMetal, ITEMS, MATERIALS, material, metalLevel, PRIORITY, toolBoost, toolName, TOOL_KINDS, TOOL_METALS,
  type Activity, type GameEvent, type ItemId, type MaterialId, type Skill, type Tool, type ToolKind, type ToolMetal,
} from '../../shared';
import { RANGED } from '../arena/weapons';
import { isTester, type Character } from './character';
import { oneOf } from './loot';
import { keyOf, whole } from './save';
import { between, pick, type Rng } from './rng';

/**
 * The forge: smiths turn ore and logs into weapons, armor and tools, each with its maker's name on it.
 * They keep whatever they don't have yet. Other weapons go to the arena, where fighters find them,
 * and armor and tools go on the shelf, where anybody can buy them with !shop.
 */

/** Something to make, and what it takes. */
export interface Blueprint {
  /** One of the two: something to wear or wield, or a tool. */
  item?: ItemId;
  tool?: { kind: ToolKind; metal: ToolMetal };
  ore: MaterialId | null;
  /** How much ore, and how many logs of any kind. */
  ores: number;
  logs: number;
  /** The Smithing level it takes. */
  level: number;
}

const piece = (item: ItemId, level: number, ore: MaterialId | null, ores: number, logs = 0): Blueprint => ({ item, level, ore, ores, logs });

/** Add a row and smiths can make it. Legendaries stay out, because those only come from events. */
export const BLUEPRINTS: readonly Blueprint[] = [
  piece('walking-stick', 0, null, 0, 1),
  piece('wooden-sword', 0, null, 0, 2),
  piece('frying-pan', 0, 'copper', 3),
  piece('slingshot', 5, null, 0, 1),
  piece('spear', 20, 'copper', 3, 1),
  piece('bow', 30, null, 0, 3),
  piece('iron-sword', 40, 'iron', 4, 1),
  piece('miners-helmet', 55, 'iron', 4),
  piece('war-hammer', 90, 'iron', 7, 1),
  piece('viking-helmet', 105, 'iron', 6),
  piece('battle-axe', 125, 'silver', 5, 1),
  piece('chainmail-shirt', 160, 'silver', 8),
  piece('katana', 200, 'silver', 6, 1),
  piece('trident', 280, 'gold', 6, 1),
  piece('crown', 320, 'gold', 8),
  piece('sabatons', 450, 'cobalt', 5),
  piece('knight-helm', 480, 'cobalt', 6),
  piece('plate-greaves', 540, 'cobalt', 7),
  piece('knights-plate', 620, 'cobalt', 10),
  ...(Object.keys(TOOL_METALS) as ToolMetal[]).flatMap((metal) => TOOL_KINDS.map((kind): Blueprint => ({ tool: { kind, metal }, ore: metal, ores: 3, logs: 1, level: metalLevel(metal) }))),
];

/** From the forge's own scrap, so that nobody ever stands there with nothing to do. */
const SCRAP = ['a horseshoe', 'a bag of nails', 'a door hinge', 'a coat hook', 'a bent spoon', 'a very small bell'];

/** The end of every piece: into the water with it. In seconds. */
export const QUENCH = 3.2;
const TAKES: [number, number] = [32, 52];
/** What the forge pays for a piece at once, next to what went into it. The arena pays more, because it never pays again. */
const PAYS = 1.2, ARENA_PAYS = 1.8;
/** What a buyer pays. The smith gets half of it. */
const PRICE = 4;
/** Nobody spends more than this share of everything they have. */
const SHARE = 0.5;
/** Pieces that fit on the shelf, and weapons that wait for the next battle. The oldest go when there are more. */
const SHELF = 60, RACK = 90;

/** What a smith is busy with. Without a plan it is something small from scrap. */
export interface Work { plan: Blueprint | null; name: string }

/** Who made something. The key is the one they are saved under, so it still fits when the town opens again. */
export interface Maker { key: string; name: string }

export interface Good { item?: ItemId; tool?: Omit<Tool, 'maker'>; fine: boolean; price: number; maker: Maker }

/** A weapon with its smith, if it has one. */
export interface Arm { item: ItemId; maker: Maker | null }

export const nameOf = (b: Blueprint) => (b.item ? ITEMS[b.item].name : toolName(b.tool!));
const aPiece = (name: string, fine: boolean) => oneOf({ name: fine ? `masterwork ${name}` : name });
/** "Fern's katana", "their own katana", or "a katana" when nobody signed it. */
export const signed = ({ item, maker }: Arm, holder: Character) => (!maker ? oneOf(ITEMS[item]) : `${maker.key === keyOf(holder) ? 'their own' : `${maker.name}'s`} ${ITEMS[item].name}`);

/** How often a piece cracks. New smiths lose about one in five, and nobody is ever quite safe. */
export const crackChance = (smithing: number, level: number) => Math.min(0.5, Math.max(0.02, 0.2 + (level - smithing) / 300));
/** Logs are only for handles, so the plainest go first. */
const LOGS = (Object.keys(MATERIALS) as MaterialId[]).filter((id) => material(id).kind === 'wood').sort((a, b) => material(a).value - material(b).value);
const LOG_VALUE = 2;
const valueOf = (b: Blueprint) => (b.ore ? material(b.ore).value * b.ores : 0) + b.logs * LOG_VALUE;

/** Which tool each kind of work takes, and what it is called to do it. */
const FOR: Record<ToolKind, { activity: Activity; skill: Skill; verb: string }> = {
  rod: { activity: 'fish', skill: 'Fishing', verb: 'fishes' }, axe: { activity: 'chop', skill: 'Woodcutting', verb: 'chops' }, pick: { activity: 'mine', skill: 'Mining', verb: 'mines' },
};
const faster = (t: Omit<Tool, 'maker'>) => `now ${FOR[t.kind].verb} ${Math.round(toolBoost(t) * 100)}% faster`;

const makerOf = (c: Character): Maker => ({ key: keyOf(c), name: whole(c.name) });
const isWeapon = (id: ItemId) => ITEMS[id].slot === 'held';

/** What is kept of the forge while the town is closed. */
export interface SavedForge { shelf: Good[]; rack: Arm[] }

export interface ForgeHost {
  readonly time: number;
  /** The character saved under a key, if they are in town. */
  find(key: string): Character | undefined;
  random: Rng;
  skill(c: Character, s: Skill): number;
  spend(c: Character, id: MaterialId, n: number): boolean;
  /** An item of their own. They show it to everybody before they put it on. */
  keep(c: Character, item: ItemId, story: string): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  note(c: Character, text: string): void;
  /** Something a camera should see. */
  show(c: Character, score: number, caption: string): void;
}

export class Forge {
  /** For sale, oldest first. */
  readonly shelf: Good[] = [];
  /** Weapons for the next battle, oldest first. */
  readonly rack: Arm[] = [];

  constructor(private host: ForgeHost) {}

  /** Everything that somebody has the skill and the materials for. */
  private possible(c: Character): Blueprint[] {
    const smithing = this.host.skill(c, 'Smithing');
    const logs = LOGS.reduce((n, id) => n + (c.materials[id] ?? 0), 0);
    return BLUEPRINTS.filter((b) => b.level <= smithing && b.logs <= logs && (!b.ore || (c.materials[b.ore] ?? 0) >= b.ores));
  }

  /** Decides what to make next: a better tool for themselves, then something they don't have, then whatever sells. */
  start(c: Character) {
    const { random, time } = this.host;
    const can = this.possible(c);
    const skillFor = (b: Blueprint) => this.host.skill(c, FOR[b.tool!.kind].skill);
    const upgrades = can.filter((b) => b.tool && toolBoost({ ...b.tool, fine: false }) > toolBoost(c.tools[b.tool.kind]));
    const wanted = can.filter((b) => b.item && !c.owned.has(b.item));
    const plan = upgrades.sort((a, b) => TOOL_METALS[b.tool!.metal] - TOOL_METALS[a.tool!.metal] || skillFor(b) - skillFor(a))[0]
      ?? (wanted.length && random() < 0.7 ? wanted.at(-1)! : can.length ? (random() < 0.5 ? can.reduce((a, b) => (valueOf(b) > valueOf(a) ? b : a)) : pick(random, can)) : null);
    c.work = { plan, name: plan ? oneOf({ name: nameOf(plan) }) : pick(random, SCRAP) };
    c.nextResult = time + QUENCH + between(random, ...TAKES) / (1 + this.host.skill(c, 'Smithing') / 600);
  }

  /** Out of the water it comes, in one piece or in two. */
  finish(c: Character) {
    const { host } = this;
    const { plan, name } = c.work!;
    c.work = null;
    if (!plan) {
      c.coins += 1 + Math.floor(host.random() * 2);
      if (c.userId) host.emit(PRIORITY.progress, 'forge', [c], `hammered out ${name}`);
      return;
    }
    // They may have given their ore or logs away in the meantime.
    if (!this.possible(c).includes(plan)) return;
    const smithing = host.skill(c, 'Smithing');
    const cracked = host.random() < crackChance(smithing, plan.level);
    // Most of the metal of a cracked piece can be melted down again.
    if (plan.ore) host.spend(c, plan.ore, cracked ? Math.ceil(plan.ores / 3) : plan.ores);
    for (let n = plan.logs; n > 0; n--) host.spend(c, LOGS.find((id) => c.materials[id])!, 1);
    if (cracked) {
      if (c.userId || host.random() < 0.1) host.emit(PRIORITY.progress, 'forge', [c], `cracked ${name} on the anvil`);
      return;
    }
    const fine = host.random() < 0.02 + smithing / 12_000;
    const what = aPiece(nameOf(plan), fine);
    const { item, tool } = plan;
    if (tool) {
      const made = { ...tool, fine };
      if (toolBoost(made) <= toolBoost(c.tools[tool.kind])) return this.sell(c, plan, fine, what);
      c.tools[tool.kind] = { ...made, maker: c.name };
      host.emit(fine ? PRIORITY.milestone : PRIORITY.progress, 'forge', [c], `forged ${what} and ${faster(made)}`);
      if (c.userId || fine) host.show(c, 50 + TOOL_METALS[tool.metal] * 40 + (fine ? 8 : 0), `${c.name} forged ${what}`);
      return;
    }
    if (!c.owned.has(item!)) {
      c.makers[item!] = c.name;
      return host.keep(c, item!, `forged ${fine ? what : oneOf(ITEMS[item!], ITEMS[item!].grade)}`);
    }
    this.sell(c, plan, fine, what);
  }

  private sell(c: Character, plan: Blueprint, fine: boolean, what: string) {
    const { host, shelf, rack } = this;
    const worth = valueOf(plan) * (fine ? 2 : 1), forArena = !!plan.item && isWeapon(plan.item);
    c.coins += Math.ceil(worth * (forArena ? ARENA_PAYS : PAYS));
    if (isTester(c)) return;
    if (forArena) {
      rack.push({ item: plan.item!, maker: makerOf(c) });
      if (rack.length > RACK) rack.shift();
    } else {
      shelf.push({ item: plan.item, tool: plan.tool && { ...plan.tool, fine }, fine, price: Math.ceil(worth * PRICE), maker: makerOf(c) });
      if (shelf.length > SHELF) shelf.shift();
    }
    const words = `forged ${what} for the ${forArena ? 'arena' : 'shop'}`;
    if (fine) {
      host.emit(PRIORITY.milestone, 'forge', [c], words);
      host.show(c, 56, `${c.name} ${words}`);
    } else if (c.userId) host.emit(PRIORITY.progress, 'forge', [c], words);
  }

  /** A smith's weapon to take the place of an ordinary one that is just as good, if there is one. */
  arm(like: ItemId): Arm {
    const same = (id: ItemId) => ITEMS[id].grade === ITEMS[like].grade && !!RANGED[id] === !!RANGED[like];
    const i = this.rack.findIndex(({ item }) => same(item));
    return i < 0 ? { item: like, maker: null } : this.rack.splice(i, 1)[0];
  }

  /**
   * Buys one thing: a better tool, first of all for the work they are going back to, or else armor that they don't have.
   * What they carry goes first, and the bank pays the rest.
   */
  buy(c: Character) {
    const { host, shelf } = this;
    const budget = Math.floor((c.coins + c.banked) * SHARE);
    const rank = ({ tool, item, price, maker }: Good): number => {
      if (maker.key === keyOf(c) || price > budget) return 0;
      if (tool) {
        const better = toolBoost(tool) - toolBoost(c.tools[tool.kind]);
        return better > 0 ? 10 + better + (FOR[tool.kind].activity === c.resume ? 10 : 0) : 0;
      }
      return c.owned.has(item!) ? 0 : 1 + GRADES.indexOf(ITEMS[item!].grade) - price / 1e6;
    };
    const best = shelf.reduce((a, g, i) => (rank(g) > (a < 0 ? 0 : rank(shelf[a])) ? i : a), -1);
    if (best < 0) {
      if (c.userId) host.emit(PRIORITY.progress, 'shop', [c], shelf.length ? 'went to the forge shop and found nothing they need and can afford' : 'went to the forge shop, but the shelf is empty');
      return;
    }
    const [{ item, tool, price, fine, maker }] = shelf.splice(best, 1);
    const smith = host.find(maker.key);
    const carried = Math.min(c.coins, price);
    c.coins -= carried;
    c.banked -= price - carried;
    const name = `${maker.name}'s ${fine ? 'masterwork ' : ''}${item ? ITEMS[item].name : toolName(tool!)}`;
    if (smith) {
      smith.coins += Math.floor(price / 2);
      host.note(smith, `sold ${aPiece(item ? ITEMS[item].name : toolName(tool!), fine)} to ${c.name}`);
    }
    if (tool) {
      c.tools[tool.kind] = { ...tool, maker: maker.name };
      host.emit(PRIORITY.progress, 'shop', [c], `bought ${name} and ${faster(tool)}`);
    } else {
      c.makers[item!] = maker.name;
      host.keep(c, item!, `bought ${name}`);
    }
  }

  /** Puts back what was on the shelf and the rack, leaving out whatever the game doesn't have any more. */
  restore({ shelf = [], rack = [] }: Partial<SavedForge>) {
    const isMaker = (m: Maker | null) => typeof m?.key === 'string' && typeof m.name === 'string', exists = (id?: ItemId) => !!id && Object.hasOwn(ITEMS, id);
    this.shelf.splice(0, Infinity, ...shelf.filter((g) => g.price > 0 && isMaker(g.maker) && (g.tool ? TOOL_KINDS.includes(g.tool.kind) && isToolMetal(g.tool.metal) : exists(g.item))));
    this.rack.splice(0, Infinity, ...rack.filter((a) => isMaker(a.maker) && exists(a.item)));
  }

  /** What the residents made before the town opened, so that neither the shop nor the arena starts out empty. */
  stockUp(r: Rng, smiths: readonly Character[]) {
    for (const smith of smiths) {
      const can = BLUEPRINTS.filter((b) => b.level <= this.host.skill(smith, 'Smithing'));
      for (let n = 0; n < 2; n++) {
        const plan = pick(r, can);
        if (plan.item && isWeapon(plan.item)) this.rack.push({ item: plan.item, maker: makerOf(smith) });
        else this.shelf.push({ item: plan.item, tool: plan.tool && { ...plan.tool, fine: false }, fine: false, price: Math.ceil(valueOf(plan) * PRICE), maker: makerOf(smith) });
      }
    }
  }
}
