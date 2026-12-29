import { aPack, GOODS, GOODS_IDS, LAND_IDS, LANDS, MAX_SKILL, packingFor, payFor, PRIORITY, valueOf, XP_PER_MINUTE, type GameEvent, type GoodsId, type Item, type LandId, type MaterialId, type Pack, type Skill } from '../../shared';
import type { Character } from './character';
import { rollLoot } from './loot';
import { between, pickWeighted, type Rng } from './rng';
import type { Moment } from './sim';

/** Trade packs: which one somebody ties up, what a land pays for it today, and what happens when it gets there. */

/** What packs need from the town. */
export interface TradePost {
  readonly time: number;
  random: Rng;
  skill(c: Character, s: Skill): number;
  gain(c: Character, s: Skill, minutes: number): void;
  earn(c: Character, xp: number): void;
  spend(c: Character, id: MaterialId, n: number): boolean;
  find(c: Character, item: Item, where: string): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string, extra?: { group?: string; plural?: string }): void;
  moment(m: Moment): void;
  place(c: Character): string;
}

/** Activities that take a pack somewhere. */
const WITH_PACK = new Set<string>(['pack', 'sail']);

/** Seconds it takes to tie a pack up, and to have it weighed and paid for. */
const TYING: [number, number] = [16, 24];
const SELLING: [number, number] = [5, 8];

/** How fast they walk with a pack on, next to their normal pace: a beginner, and a master of Hauling. */
const LADEN: [number, number] = [0.75, 0.97];

/** A land forgets half of what it bought in this many seconds. */
const FORGETS = 20 * 60;
/** The least and the most that a land's appetite makes of a price. */
const APPETITE: [number, number] = [0.7, 1.3];

/** On top of the minutes on the road, as minutes of practice for every kilometre. */
const LESSON = 3;
/** Experience for getting there, in minutes of ordinary work. */
const DELIVERED = 2;
/** A find for about every nine minutes on the road, like any other work. */
const LOOT_PER_METRE = 0.4 / 350;
/** Now and then a pack takes a knock on the way. */
const KNOCK = 0.05, KNOCKED = 0.8;
/** A sale from this many coins is worth more than an ordinary line. */
const BIG_SALE = 250;

export class Packs {
  /** What each land has bought lately, and when that was last looked at. */
  private bought = new Map<LandId, { at: number; packs: Map<GoodsId, number> }>();

  constructor(private town: TradePost) {}

  /** Has a pack on their back. One that they left at the trade post for something else waits for them there. */
  carries(c: Character) { return c.pack !== null && WITH_PACK.has(c.activity); }

  /** How fast somebody walks, next to what they would without a pack. */
  pace(c: Character): number {
    if (!this.carries(c) || c.spot?.place === 'depot') return 1;
    return LADEN[0] + (LADEN[1] - LADEN[0]) * Math.min(1, this.town.skill(c, 'Hauling') / MAX_SKILL);
  }

  /**
   * The best pack they can tie up now for lands on this side of the sea, or for the ones across it. Null when they have nothing to put in one.
   * Mostly they go where the most is to be had for it, which is far away.
   */
  best(c: Character, overseas = false): Pack | null {
    const level = this.town.skill(c, 'Hauling');
    const able = GOODS_IDS.flatMap((goods) => {
      const contents = goods === 'mail' || GOODS[goods].level > level ? null : packingFor(goods, c.materials);
      return contents ? [{ goods, value: valueOf(goods, contents) }] : [];
    });
    if (!able.length) return null;
    const offers = LAND_IDS.filter((id) => LANDS[id].overseas === overseas).map((to) => {
      const priced = able.map((p) => ({ pack: { ...p, to }, pay: payFor(p, to, this.demand(to, p.goods)) }));
      return priced.reduce((a, b) => (b.pay > a.pay ? b : a));
    });
    return pickWeighted(this.town.random, offers.map((o) => [o.pack, o.pay ** 2] as const));
  }

  /** Decides what goes in the pack, so that everybody can be told what they are busy with. Without anything to sell, there is always the mail. */
  start(c: Character, overseas = false) {
    c.packing = c.pack ? null : this.best(c, overseas) ?? (overseas ? null : { goods: 'mail', value: 0, to: this.anywhere() });
  }

  /** The pack is ready to go. */
  finish(c: Character, overseas = false) {
    if (c.pack) return this.address(c, overseas);
    // What they had in mind may have been used up since.
    if (!c.packing || !packingFor(c.packing.goods, c.materials)) this.start(c, overseas);
    const made = c.packing;
    c.packing = null;
    if (!made) return;
    for (const [id, n] of packingFor(made.goods, c.materials)!) this.town.spend(c, id, n);
    c.pack = made;
    if (c.userId) this.town.emit(PRIORITY.progress, 'pack', [c], made.goods === 'mail' ? `is taking the mail to ${LANDS[made.to].name}` : `packed ${aPack(made.goods)} for ${LANDS[made.to].name}`, { group: 'pack', plural: 'packed up goods to trade' });
  }

  /** A pack for the other side of the sea can also go by land, and the other way round. */
  address(c: Character, overseas: boolean) {
    const { pack } = c;
    if (!pack || LANDS[pack.to].overseas === overseas) return;
    pack.to = LAND_IDS.filter((id) => LANDS[id].overseas === overseas).reduce((a, b) => (payFor(pack, b, this.demand(b, pack.goods)) > payFor(pack, a, this.demand(a, pack.goods)) ? b : a));
  }

  private anywhere() { return pickWeighted(this.town.random, LAND_IDS.filter((id) => !LANDS[id].overseas).map((id) => [id, 1] as const)); }

  /**
   * How much a land wants something, as a part of the ordinary price. It pays less for what it gets a lot of and more for what it is short of,
   * by each pack's share of the trade, so that it is the same for ten people as for ten thousand.
   */
  demand(land: LandId, goods: GoodsId): number {
    if (goods === 'mail') return 1;
    const packs = this.lately(land), sorts = GOODS_IDS.length - 1;
    let all = sorts;
    for (const n of packs.values()) all += n;
    const share = ((packs.get(goods) ?? 0) + 1) / all;
    return Math.max(APPETITE[0], Math.min(APPETITE[1], (share * sorts) ** -0.35));
  }

  private lately(land: LandId): Map<GoodsId, number> {
    const now = this.town.time;
    let b = this.bought.get(land);
    if (!b) this.bought.set(land, (b = { at: now, packs: new Map() }));
    if (now - b.at > 1) {
      const left = 0.5 ** ((now - b.at) / FORGETS);
      for (const [goods, n] of b.packs) b.packs.set(goods, n * left);
      b.at = now;
    }
    return b.packs;
  }

  /**
   * The pack is where it was going: they are paid for it and learn from the trip. Returns the coins.
   * `bonus` is for whoever had a harder time of it than others, such as 1.2 after a fight with pirates.
   */
  deliver(c: Character, bonus = 1): number {
    const { pack } = c, { random: r } = this.town;
    if (!pack) return 0;
    const { goods, to } = pack, { name, far, danger } = LANDS[to];
    const knocked = goods !== 'mail' && r() < KNOCK;
    const pay = Math.max(1, Math.round(payFor(pack, to, this.demand(to, goods)) * bonus * (knocked ? KNOCKED : 1)));
    c.pack = null;
    c.coins += pay;
    if (goods !== 'mail') this.lately(to).set(goods, (this.lately(to).get(goods) ?? 0) + 1);
    this.town.gain(c, 'Hauling', (far / 1000) * LESSON * danger);
    this.town.earn(c, DELIVERED * XP_PER_MINUTE);
    const what = goods === 'mail' ? 'the mail' : `${aPack(goods)}${knocked ? ', a little squashed,' : ''}`;
    const text = `delivered ${what} to ${name} for ${pay.toLocaleString('en')} coins`;
    const big = pay >= BIG_SALE;
    if (c.userId || big) {
      this.town.emit(big ? PRIORITY.milestone : PRIORITY.progress, 'deliver', [c], text, { group: `deliver ${to}`, plural: `delivered packs to ${name}` });
      this.town.moment({ kind: 'deliver', score: 40 + Math.min(20, pay / 25) + (c.userId ? 6 : 0), subjects: [c.id], caption: `${c.name} ${text}`, place: this.town.place(c) });
    }
    if (r() < far * LOOT_PER_METRE) this.town.find(c, rollLoot(r), `on the way to ${name}`);
    return pay;
  }

  /** The pack is gone. `how` reads on from it: "to pirates". */
  lose(c: Character, how: string) {
    if (!c.pack) return;
    const { goods } = c.pack;
    c.pack = null;
    this.town.emit(PRIORITY.progress, 'deliver', [c], `lost ${goods === 'mail' ? 'the mail' : aPack(goods)} ${how}`);
  }

  /** How long the next thing takes at the trade post, or over the counter of a land. */
  takes(selling: boolean) { return between(this.town.random, ...(selling ? SELLING : TYING)); }
}
