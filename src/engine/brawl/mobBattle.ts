import { MOB_FIGHTERS, MOBS, type Grade, type Mob, type MobMove, type MoveStyle, type Skill } from '../../shared';
import type { Character } from '../sim/character';
import { between, type Rng } from '../sim/rng';
import { knack } from '../sim/skills';
import { BACK_IN, callBack, gradeOf, ORB, THROW_TAKES, type Bout, type BoutAct } from '../taming/summons';
import type { Point } from './ground';
import { across, type Site } from './site';

/**
 * A mob battle: two people settle a score without laying a hand on each other. Both send out as many mobs as the other one
 * can, one after the other, and the mobs take turns. One that has had enough falls over and goes back into its orb, none the
 * worse for it. Whoever runs out first has lost.
 */

/** Seconds. A battle that is still going after `long` turns wild, and at `most` whoever has more left wins. */
export const MOB_TIMING = { long: 55, most: 90 } as const;
/** Mobs on each side, at most. */
const TEAM = 3;
/** How far from the middle the mobs stand, and their owners. */
export const PLACES = { mob: 1.3, owner: 2.7 } as const;

/** Seconds from the start of a move until it lands. */
const LANDS: Record<MoveStyle, number> = { rush: 0.85, leap: 1, zigzag: 1.35, throw: 1.1 };
/** From there until the next one begins, and how long a mob lies there before it goes home. */
const BREATHER: [number, number] = [0.75, 1.15], FAINTS = 1.5;
/** Just before a blow would land, whoever is quick enough jumps out of its way. */
const DODGES = 0.22;

/** Health is 100, times how tough a mob is. A better grade gives harder and takes less, but any mob can beat any other. */
const HARM: [number, number] = [15, 29];
const MIGHT: Record<Grade, number> = { Common: 1, Uncommon: 1.05, Rare: 1.1, Epic: 1.17, Legendary: 1.25 };
const HITS = 0.84;
const SPECIAL = { often: 0.3, harm: 1.6, hits: 0.7 };
const WILD = 1.7;

export interface Contender { mob: Mob; /** 0 to 1. */ health: number }
interface Side { c: Character; team: Contender[]; /** Which of them is out, or about to be. */ now: number }
/** The latest move. Everything about it is settled when it begins, and shows once it lands. */
export interface Move { side: 0 | 1; name: string; at: number; lands: number; hits: boolean; done: boolean; /** Health it takes away, as a share. */ harm: number }

interface Host { readonly time: number; random: Rng; skill(c: Character, s: Skill): number }

/** Their best ones, with the very best kept for last. */
function teamOf(c: Character, size: number): Contender[] {
  return [...c.mobs].sort((a, b) => gradeOf(b) - gradeOf(a)).slice(0, size).reverse().map((mob) => ({ mob, health: 1 }));
}

export const canBattle = (a: Character, b: Character) => a.mobs.length > 0 && b.mobs.length > 0;

/** What 1000 in Taming is worth against a beginner, see `knack`: so much more chance to hit, and so many times as hard a blow. The same the other way round. */
const EDGE = 0.17, HARDER = 1.5;

export class MobBattle {
  readonly sides: [Side, Side];
  move: Move | null = null;
  private turn: 0 | 1;
  private nextAt = Infinity;
  /** Whose next mob is due, if anybody's is. */
  private sends: 0 | 1 | null = null;

  /** `left` and `right` as seen from the front. */
  constructor(private host: Host, private site: Site, left: Character, right: Character) {
    const size = Math.min(TEAM, left.mobs.length, right.mobs.length);
    this.sides = [left, right].map((c) => ({ c, team: teamOf(c, size), now: 0 })) as [Side, Side];
    this.turn = host.random() < 0.5 ? 0 : 1;
  }

  /** Both throw their first orb. */
  begin() {
    this.send(0);
    this.send(1);
    this.nextAt = this.host.time + ORB.opens + 1.1;
  }

  /** Time goes by. Says which side has lost, once one has. */
  step(began: number): 0 | 1 | null {
    const { time } = this.host, { move } = this;
    if (move && !move.done && time >= move.lands) {
      move.done = true;
      const foe = this.other(move.side), hurt = this.out(foe);
      if (move.hits) hurt.health = Math.max(0, hurt.health - move.harm);
      if (hurt.health === 0) {
        if (this.sides[foe].now === this.sides[foe].team.length - 1) return foe;
        this.sends = foe;
        this.nextAt = move.lands + FAINTS + ORB.back + 0.2;
      }
    }
    if (time < this.nextAt) return null;
    if (this.sends !== null) {
      const side = this.sends;
      this.sends = null;
      this.sides[side].now++;
      this.send(side);
      // Whoever comes in fresh gets to go first.
      this.turn = side;
      this.nextAt = time + ORB.opens + 0.9;
      return null;
    }
    if (time - began > MOB_TIMING.most) return this.left(0) < this.left(1) ? 0 : 1;
    this.strike(time, time - began > MOB_TIMING.long);
    return null;
  }

  other(side: 0 | 1): 0 | 1 { return side ? 0 : 1; }
  /** The mob that is out on this side. */
  out(side: 0 | 1): Contender { return this.sides[side].team[this.sides[side].now]; }
  /** All the health that a side has left. */
  private left(side: 0 | 1) { return this.sides[side].team.reduce((n, m) => n + m.health, 0); }

  /** Until when somebody is busy throwing an orb. */
  isThrowing(c: Character) { return !!c.summon?.bout && this.host.time < c.summon.at + THROW_TAKES; }

  private send(side: 0 | 1) {
    const { time } = this.host, { c } = this.sides[side], { mob } = this.out(side), foe = this.other(side), at = this.place(side);
    const bout: Bout = { ...at, y: this.site.y, foe: this.place(foe), foeKind: this.out(foe).mob.kind, act: { kind: 'ready', at: time + ORB.opens } };
    // For as long as it takes. It is called back at the end.
    c.summon = { mob, at: time, until: time + 600, charge: null, caught: null, bout };
    // The one that is out already has somebody else before it now.
    const o = this.sides[foe].c.summon;
    if (o?.bout) this.sides[foe].c.summon = { ...o, bout: { ...o.bout, foeKind: mob.kind } };
  }

  private place(side: 0 | 1): Point {
    const { x, z, front } = this.site, along = side ? PLACES.mob : -PLACES.mob, line = across(front);
    return { x: x + Math.sin(line) * along, z: z + Math.cos(line) * along };
  }

  private strike(time: number, wild: boolean) {
    const { host, turn: side } = this, { random } = host, foe = this.other(side);
    const mine = this.out(side), theirs = this.out(foe), a = MOB_FIGHTERS[mine.mob.kind], b = MOB_FIGHTERS[theirs.mob.kind];
    const special = random() < SPECIAL.often, move: MobMove = special ? a.special : a.usual;
    // The better tamer has the better trained mobs.
    const better = knack(host, this.sides[side].c, 'mobs') - knack(host, this.sides[foe].c, 'mobs');
    const hits = random() < (special ? SPECIAL.hits : HITS) - (b.quick - a.quick) * 0.18 + better * EDGE;
    const might = MIGHT[MOBS[mine.mob.kind].grade] / MIGHT[MOBS[theirs.mob.kind].grade];
    const harm = (between(random, ...HARM) * (special ? SPECIAL.harm : 1) * (wild ? WILD : 1) * might * HARDER ** better) / (100 * b.tough), lands = time + LANDS[move.style];
    this.move = { side, name: move.name, at: time, lands, hits, done: false, harm };
    const faints = hits && theirs.health <= harm;
    this.act(side, { kind: 'strike', at: time, lands, style: move.style, color: move.color ?? null, hits, hard: special });
    this.act(foe, hits ? { kind: faints ? 'faint' : 'hurt', at: lands } : { kind: 'dodge', at: lands - DODGES });
    if (faints) this.sides[foe].c.summon!.until = lands + FAINTS + ORB.back;
    this.turn = foe;
    this.nextAt = lands + between(random, ...BREATHER);
  }

  private act(side: 0 | 1, act: BoutAct) {
    const { c } = this.sides[side];
    if (c.summon?.bout) c.summon = { ...c.summon, bout: { ...c.summon.bout, act } };
  }

  /** It is decided. The mob that is still standing takes a bow. */
  end(loser: 0 | 1) {
    const { time } = this.host, { move } = this, winner = this.other(loser);
    const near = move !== null && move.side === winner && time - move.lands < BACK_IN && (this.sides[winner].c.summon?.bout?.act as { style?: MoveStyle } | undefined)?.style !== 'throw';
    this.act(winner, { kind: 'won', at: (near ? move.lands : time) + BACK_IN, near });
    // When time ran out, the loser's mob is still on its feet, and just goes home.
    if (this.out(loser).health > 0) callBack(this.sides[loser].c, time);
  }

  /** Everybody back into their orbs. */
  callBack() { for (const { c } of this.sides) if (c.summon?.bout) callBack(c, this.host.time); }
}
