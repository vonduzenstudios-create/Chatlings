import { ITEMS } from '../../shared';
import { signed } from '../sim/smithing';
import { gap, HEALTH, opening, type Fighter, type Supply } from './fighter';
import type { Wild } from './venues';
import { powerOf, RANGED, treasureOf } from './weapons';

/** Tells the cameras and the screen what is going on in a battle. */

/** Something in the battle worth filming, best first. With two subjects, the first is the one it is about. */
export interface Spot { kind: 'duel' | 'shoot' | 'chase' | 'ambush' | 'hide' | 'arm' | 'flee' | 'hunt' | 'search' | 'close-call'; subjects: number[]; score: number; caption: string }

/** "a katana", or "Fern's katana". */
const armOf = ({ weapon, maker, c }: Fighter) => signed({ item: weapon!, maker }, c);

/** "a care package with a sun blade" */
const crateOf = ({ weapons }: Supply, { c }: Fighter) => (weapons.length ? `a care package with ${signed(weapons[0], c)}` : 'an empty care package');

/** How much more worth filming the better ones are. */
const rich = ({ weapons: [prize] }: Supply) => (prize && treasureOf(prize.item) === 'Legendary' ? 10 : 0);

const isShooting = (f: Fighter) => !!f.foe && f.clear && !!f.weapon && !!RANGED[f.weapon];

/** `around` visits everyone within some metres of a fighter. */
export function findSpots(fighting: readonly Fighter[], around: (f: Fighter, reach: number, visit: (o: Fighter, distance: number) => void) => void, wild?: Wild): Spot[] {
  const spots: Spot[] = [];
  const bonus = (f: Fighter) => (f.c.userId ? 14 : 0) + Math.min(12, f.knockouts * 2);
  /** Whoever is closest on somebody's heels. */
  const behind = new Map<Fighter, Fighter>();
  for (const f of fighting) if (f.foe) {
    const other = behind.get(f.foe);
    if (!other || gap(f.c, f.foe.c) < gap(other.c, f.foe.c)) behind.set(f.foe, f);
  }
  for (const f of fighting) {
    // Still on their way down.
    if (f.stage !== 'fighting') continue;
    const { foe } = f;
    const { id, name } = f.c;
    const hunter = behind.get(f) ?? null;
    const close = hunter ? gap(hunter.c, f.c) : Infinity;
    const add = (kind: Spot['kind'], score: number, caption: string, other?: Fighter) =>
      spots.push({ kind, subjects: other ? [id, other.c.id] : [id], score: score + bonus(f) + (other ? bonus(other) : 0), caption });
    const drama = foe ? (2 * HEALTH - f.health - foe.health) / 7 : 0;
    if (f.mode === 'escape') {
      if (hunter && close < 14) add('chase', 56 + (HEALTH - f.health) / 9, `${name} is running from ${hunter.c.name}`, hunter);
      else add('hide', 40, `${name} is getting away`);
    } else if (foe && foe.mode !== 'escape' && gap(foe.c, f.c) < 2.2) {
      // Each fight once, told from the side of whoever is on the attack.
      if (foe.foe === f && id > foe.c.id) continue;
      add('duel', 44 + drama, duelCaption(f, foe), foe);
    } else if (f.mode === 'hide') {
      let passing: Fighter | null = null, distance = 8;
      if (f.pose === 'hide') around(f, distance, (o, d) => { if (o !== f && d < distance && o.pose !== 'hide') { passing = o; distance = d; } });
      const other = passing as Fighter | null;
      if (other) add('ambush', 60 - distance, f.health < 50 ? `${name} is hiding from ${other.c.name}` : `${name} is lying in wait for ${other.c.name}`, other);
      else add('hide', f.health < 50 ? 34 : 24, `${name} ${f.health < 50 ? 'is getting their breath back' : 'is hiding'}`);
    } else if (opening(f)) add('arm', 52 + rich(f.supply!), `${name} is opening ${crateOf(f.supply!, f)}`);
    else if (f.mode === 'arm' && f.supply?.kind === 'crate') add('arm', 40 + rich(f.supply), `${name} is running for ${crateOf(f.supply, f)}`);
    else if (foe && opening(foe) && gap(foe.c, f.c) < 18) add('hunt', 54 + rich(foe.supply!), `${name} is after ${foe.c.name}, who is opening ${crateOf(foe.supply!, foe)}`, foe);
    else if (f.mode === 'arm') add('arm', 20, `${name} is looking for a weapon`);
    else if (f.mode === 'flee') add('flee', 32, `${name} is running from the storm`);
    else if (foe && isShooting(f)) add('shoot', 46 + drama + (foe.foe === f ? 6 : 0), `${name} is shooting at ${foe.c.name}`, foe);
    // The chase is told from the side of whoever is running.
    else if (foe && foe.mode !== 'escape') add('hunt', 30, `${name} is going after ${foe.c.name}`);
    else if (wild && !foe && f.mode === 'roam') {
      // Two who are about to run into each other, or just miss each other.
      let other: Fighter | null = null, distance = 26;
      around(f, distance, (o, d) => { if (o !== f && o.stage === 'fighting' && !o.foe && d > 7 && d < distance) { other = o; distance = d; } });
      if (other) add('close-call', 47 - distance / 2, `${name} doesn't know how close ${(other as Fighter).c.name} is`, other);
      else add('search', 18 + (f.c.id * 7) % 9, `${name} is searching ${wild.nameOf(f.c)}`);
    }
  }
  return spots.sort((x, y) => y.score - x.score).slice(0, 24);
}

/** Two people in their corners, just before a duel. */
export const greeting = (a: Fighter, b: Fighter): Spot => ({ kind: 'duel', subjects: [a.c.id, b.c.id], score: 44 + [a, b].reduce((n, f) => n + (f.c.userId ? 14 : 0) + f.knockouts * 2, 0), caption: `${a.c.name} against ${b.c.name}` });

function duelCaption(f: Fighter, foe: Fighter): string {
  const [strong, weak] = powerOf(f.weapon) >= powerOf(foe.weapon) ? [f, foe] : [foe, f];
  if (!strong.weapon) return `${strong.c.name} and ${weak.c.name} are in a fist fight`;
  return weak.weapon ? `${strong.c.name} and ${weak.c.name}: ${ITEMS[strong.weapon].name} against ${ITEMS[weak.weapon].name}` : `${strong.c.name} has ${armOf(strong)}. ${weak.c.name} has nothing`;
}

/** Reads on from "Rook is…", for someone who is still in the battle. */
export function describeFighter(f: Fighter, wild?: Wild): string {
  const { foe } = f;
  switch (f.mode) {
    case 'called': return 'on the way to the next duel';
    case 'arm': return f.supply?.kind === 'crate' ? `${opening(f) ? 'opening' : 'running for'} ${crateOf(f.supply, f)}` : 'looking for a weapon';
    case 'hide': return f.health < 50 ? 'getting their breath back' : 'hiding';
    case 'flee': return 'running from the storm';
    case 'escape': return 'running away';
    case 'hunt': case 'roam': break;
  }
  if (foe && gap(foe.c, f.c) < 2.5) return `fighting ${foe.c.name}`;
  if (foe && isShooting(f)) return `shooting at ${foe.c.name}`;
  if (foe) return `${foe.mode === 'escape' ? 'chasing' : 'going after'} ${foe.c.name}`;
  if (wild) return `searching ${wild.nameOf(f.c)}`;
  return f.weapon ? `on the prowl with ${armOf(f)}` : 'looking for a fight';
}
