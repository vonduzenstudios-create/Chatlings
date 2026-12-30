import type { Rng } from '../sim/rng';
import { gap, HEALTH, type Fighter } from './fighter';

/**
 * A knockout cup: everybody is in a duel, all the duels of a round are fought at the same time, each in a ring of its own, and
 * the winners go on to the next round, until there is only the final. Every round halves the crowd, so a thousand people take ten
 * rounds, and sixteen take four. This decides who meets whom, where and when. The fighting itself is in battle.ts.
 */

/** `call` is on the way to the next ring, `rest` is the cheer after a round. */
export type Part = 'call' | 'fight' | 'rest';
export interface Bout { a: Fighter; /** Null for somebody who is left over, and goes on without a fight. */ b: Fighter | null; x: number; z: number; over: boolean }
/** What the cameras, the view and the panel need to know. */
export interface Cup { round: number; of: number; part: Part; partAt: number; endsAt: number; /** Rings in this round, see ringAt. */ rings: number }

/** Half the width of a ring where there is room for it, and how far apart the two start. */
export const RING = 3.6, APART = 2.1;
const CALL = 5.5, REST = 2.4;
/** Seconds that a duel may take, with this many of them at once. After that, whoever has more health left wins. */
const lasts = (rings: number) => (rings === 1 ? 45 : rings <= 4 ? 24 : 16);
/** Metres from the middle that rings may be. */
const REACH = 86;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Where a ring lies, from the middle, and how large it is, when there are this many. */
export function ringAt(i: number, rings: number): { x: number; z: number; r: number } {
  if (rings === 1) return { x: 0, z: 0, r: RING * 1.7 };
  if (rings <= 8) {
    const a = (i / rings) * Math.PI * 2 + Math.PI / 4, d = rings <= 2 ? 6.5 : rings <= 4 ? 9 : 15;
    return { x: Math.sin(a) * d, z: Math.cos(a) * d, r: RING };
  }
  // Like the seeds of a sunflower, which leaves about the same room round each.
  const room = Math.min(5.2, REACH / Math.sqrt(rings)), d = room * Math.sqrt(i + 0.5);
  return { x: Math.sin(i * GOLDEN) * d, z: Math.cos(i * GOLDEN) * d, r: Math.min(RING, room * 0.76) };
}
/** How far from the middle the rings reach. */
export const cupReach = (rings: number) => (rings === 1 ? RING * 1.7 : rings <= 2 ? 11 : rings <= 4 ? 13 : rings <= 8 ? 19 : Math.min(5.2, REACH / Math.sqrt(rings)) * Math.sqrt(rings) + 3);

export const roundsFor = (entered: number) => Math.max(1, Math.ceil(Math.log2(entered)));
export function roundName({ round, of }: Pick<Cup, 'round' | 'of'>): string {
  return round >= of ? 'The final' : round === of - 1 ? 'Semifinals' : round === of - 2 ? 'Quarterfinals' : `Round ${round}`;
}

export class Bouts {
  round = 0;
  part: Part = 'fight';
  partAt = 0;
  endsAt = 0;
  list: Bout[] = [];
  private of: number;
  private mine = new Map<Fighter, Bout>();

  constructor(private random: Rng, private middle: { x: number; z: number }, entered: number) { this.of = roundsFor(entered); }

  get cup(): Cup { return { round: this.round, of: this.of, part: this.part, partAt: this.partAt, endsAt: this.endsAt, rings: this.list.length }; }

  /** Draws the next round. People who stand near each other meet, so that nobody has far to go. */
  draw(fighters: readonly Fighter[]) {
    this.round++;
    const people = [...fighters], { random } = this, bye = people.length % 2 ? people.splice(Math.floor(random() * people.length), 1)[0] : null;
    const rings = Array.from({ length: Math.ceil(fighters.length / 2) }, (_, i) => { const { x, z } = ringAt(i, Math.ceil(fighters.length / 2)); return { x: this.middle.x + x, z: this.middle.z + z }; });
    this.list = [];
    this.mine.clear();
    if (bye) this.add(bye, null, rings.pop()!);
    this.spread(people, rings, true);
  }

  /** Cuts the people and the rings in halves, side by side, until two people and one ring are left. */
  private spread(people: Fighter[], rings: { x: number; z: number }[], across: boolean) {
    if (!rings.length) return;
    if (rings.length === 1) { this.add(people[0], people[1], rings[0]); return; }
    const side = across ? 'x' : 'z', half = rings.length >> 1;
    people.sort((p, q) => p.c[side] - q.c[side]);
    rings.sort((p, q) => p[side] - q[side]);
    this.spread(people.slice(0, half * 2), rings.slice(0, half), !across);
    this.spread(people.slice(half * 2), rings.slice(half), !across);
  }

  private add(a: Fighter, b: Fighter | null, { x, z }: { x: number; z: number }) {
    const bout: Bout = { a, b, x, z, over: !b };
    this.list.push(bout);
    this.mine.set(a, bout);
    if (b) this.mine.set(b, bout);
  }

  begin(part: Part, time: number) {
    this.part = part;
    this.partAt = time;
    this.endsAt = time + (part === 'call' ? CALL : part === 'rest' ? REST : lasts(this.list.length));
  }

  /** Whoever this fighter has to beat now. */
  foeOf(f: Fighter): Fighter | null {
    const bout = this.mine.get(f);
    return !bout || bout.over || this.part !== 'fight' ? null : bout.a === f ? bout.b : bout.a;
  }
  /** Where they wait for the duel to begin. */
  cornerOf(f: Fighter): { x: number; z: number } {
    const { a, x, z } = this.mine.get(f)!, k = a === f ? -1 : 1;
    return { x: x + k * APART, z };
  }
  /** Which way their opponent is, from there. */
  facing(f: Fighter) { return this.mine.get(f)!.a === f ? Math.PI / 2 : -Math.PI / 2; }

  /** Moves the round on. Gives back who has just lost because the time is up, with whoever beat them. */
  step(time: number, fighters: readonly Fighter[]): [loser: Fighter, winner: Fighter][] {
    const lost: [Fighter, Fighter][] = [];
    if (this.part === 'fight') {
      const late = time >= this.endsAt;
      for (const bout of this.list) if (!bout.over) {
        const { a, b } = bout;
        if (a.stage !== 'fighting' || b!.stage !== 'fighting') bout.over = true;
        else if (late) {
          bout.over = true;
          lost.push(a.health < b!.health || (a.health === b!.health && this.random() < 0.5) ? [a, b!] : [b!, a]);
        }
      }
      if (this.list.every((b) => b.over)) this.begin('rest', time);
      // Whoever was further behind has the lower place.
      return lost.sort(([p], [q]) => p.health - q.health);
    }
    if (time < this.endsAt) return lost;
    if (this.part === 'rest') {
      this.draw(fighters);
      for (const f of fighters) f.health = HEALTH;
      this.begin('call', time);
    } else this.begin('fight', time);
    return lost;
  }

  far(f: Fighter) { return gap(f.c, this.cornerOf(f)) > 0.4; }
  /** Pairs that have found their corners and are greeting each other. */
  ready() { return this.list.flatMap(({ a, b }) => (b && !this.far(a) && !this.far(b) ? [[a, b] as const] : [])); }
}
