import { MEDALS, type EventResults, type Item, type Medal } from '../../shared';
import { rollGrade, rollLoot } from './loot';
import type { Rng } from './rng';

/**
 * What an event pays, and to whom. The first three get medals. After them it goes by percentages,
 * so that ten people share the prizes out as fairly as ten thousand. In a team game the winning team
 * shares everything evenly instead.
 */

/** Everyone who joins adds to the pool, on top of what the town puts in. */
const POOL = { town: 400, perPerson: 15 };
/** After the medals: which part of the others is in each bracket, what each person in it gets in coins and experience, and whether an item comes with it. */
const AFTER = [{ part: 0.05, coins: 60, xp: 100, find: true }, { part: 0.05, coins: 30, xp: 75, find: false }];
/** For everyone left. */
const TAKING_PART = { coins: 10, xp: 50 };
/** When a team wins: what each of them gets with the gold medal and an even share of the pool, and whether an ordinary find comes with it. */
const ON_THE_TEAM = { xp: 150, find: true };
/** How the medals divide what the brackets leave. */
const MEDAL_SHARE: Record<Medal, number> = { gold: 0.5, silver: 0.3, bronze: 0.2 };
/** Experience for the medals. An hour of ordinary work gives 600. */
const MEDAL_XP: Record<Medal, number> = { gold: 300, silver: 200, bronze: 150 };

export interface Bracket {
  /** First and last place in it. */
  from: number;
  to: number;
  medal: Medal | null;
  /** For each person in it. */
  coins: number;
  /** Experience, for each person in it. */
  xp: number;
  /** Whether an ordinary find comes with it. A medal without it has a better one, but not when a whole team shares it. */
  find: boolean;
  /** "Top 5%" */
  label: string;
}

export const poolOf = (joined: number) => POOL.town + joined * POOL.perPerson;

/**
 * The prizes when `n` people took part, best places first. `joined` is how many set out for it, which is what the pool goes by.
 * Only the first `placed` of them did well enough to have a place. The others get the prize for taking part.
 * Each bracket rounds up, so a small event has somebody in all of them.
 */
export function bracketsFor(n: number, { joined = n, placed = n } = {}): Bracket[] {
  const medals = Math.min(placed, MEDALS.length);
  const rest = n - medals;
  let left = poolOf(Math.max(n, joined));
  let until = 0, part = 0;
  const others: Bracket[] = [];
  const add = (to: number, coins: number, xp: number, find: boolean, name: string) => {
    if (to <= until) return;
    const from = medals + until + 1;
    others.push({ from, to: medals + to, medal: null, coins, xp, find, label: name });
    left -= (to - until) * coins;
    until = to;
  };
  for (const { part: more, coins, xp, find } of AFTER) {
    part += more;
    const to = Math.min(placed - medals, until + Math.ceil(rest * more));
    // "Top 5%" would be wrong for the fourth of ten.
    add(to, coins, xp, find, to - until === 1 ? `${ordinal(medals + to)} place` : `Top ${Math.round(part * 100)}%`);
  }
  add(rest, TAKING_PART.coins, TAKING_PART.xp, false, medals ? 'Everyone else' : 'Everyone');
  return [
    ...MEDALS.slice(0, medals).map((medal, i): Bracket => ({ from: i + 1, to: i + 1, medal, coins: Math.round(left * MEDAL_SHARE[medal]), xp: MEDAL_XP[medal], find: false, label: medal })),
    ...others,
  ];
}

/**
 * The prizes when `n` people played in teams, and the `winners` of them who won together come first. Everybody on that team gets the
 * same: gold, and an even share of the pool, after the prize for taking part for all the others.
 */
export function teamBrackets(winners: number, n: number, { joined = n } = {}): Bracket[] {
  const others = n - winners, left = poolOf(Math.max(n, joined)) - others * TAKING_PART.coins;
  const team: Bracket = { from: 1, to: winners, medal: 'gold', coins: Math.floor(left / winners), ...ON_THE_TEAM, label: 'gold' };
  return others ? [team, { from: winners + 1, to: n, medal: null, ...TAKING_PART, find: false, label: 'Everyone else' }] : [team];
}

export const bracketAt = (brackets: Bracket[], place: number) => brackets.find((b) => place <= b.to)!;

/** The item that goes with a place, if any. `legendary` is the winner's chance of one. */
export function prizeItem(r: Rng, { medal, find }: Bracket, legendary: number): Item | null {
  if (find) return rollLoot(r);
  if (medal === 'gold') return rollGrade(r, r() < legendary ? 'Legendary' : 'Epic');
  return medal && rollGrade(r, medal === 'silver' ? 'Rare' : 'Uncommon');
}

/** For the screen, below the medals. */
export const bracketRows = (brackets: Bracket[]): EventResults['brackets'] =>
  brackets.filter((b) => !b.medal).map(({ label, from, to, coins }) => ({ label, people: to - from + 1, coins }));

export const ordinal = (n: number) => `${n.toLocaleString('en')}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
