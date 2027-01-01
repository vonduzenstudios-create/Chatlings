import { LocalFeed } from './feed';
import type { Sim } from './sim/sim';
import { packPlaces, type Place, type TownMessage } from './wire';

/** Puts into messages what has changed in a town since the last time, for every page that watches it. */
export class Teller {
  readonly feed: LocalFeed;
  private sentRev = new Map<number, number>();
  private sentPlace = new Map<number, Place>();
  private sentUrgent = '';
  private lineWanted = false;

  constructor(private sim: Sim) { this.feed = new LocalFeed(sim); }

  /** All there is to know, for a page that has just opened. */
  everything(): TownMessage[] {
    this.feed.sync();
    return [{ type: 'people', people: this.everybody }, this.status()];
  }

  status(): TownMessage { return { type: 'status', status: this.feed.status() }; }

  /** A page has room for another line on the ticker. */
  wantLine() { this.lineWanted = true; }

  private get everybody() { return [...this.feed.people, ...this.feed.others]; }

  changes(): (TownMessage | ArrayBuffer)[] {
    const out: (TownMessage | ArrayBuffer)[] = [];
    this.feed.sync();
    const people = this.everybody;
    const changed = people.filter((p) => this.sentRev.get(p.id) !== p.rev);
    for (const p of changed) this.sentRev.set(p.id, p.rev);
    if (changed.length) out.push({ type: 'people', people: changed });

    const moved: Place[] = [];
    for (const p of people) {
      // Whoever is on a ship moves with it by themselves, so only their place on deck counts.
      const { x, y, z, yaw } = p.deck ?? p, { id, speed } = p, was = this.sentPlace.get(id);
      if (was && was.x === x && was.y === y && was.z === z && was.yaw === yaw && was.speed === speed) continue;
      const place = { id, x, y, z, yaw, speed };
      this.sentPlace.set(id, place);
      moved.push(place);
    }
    out.push(packPlaces(this.sim.time, moved));

    const moments = this.feed.takeMoments();
    if (moments.length) out.push({ type: 'moments', moments });
    // A health bar has to drop when the blow lands, not half a second later.
    const urgent = this.feed.urgentKey();
    if (urgent !== this.sentUrgent) {
      this.sentUrgent = urgent;
      out.push(this.status());
    }
    // Every page gets the same lines, so opening a second page doesn't use them up. One at a time, because pages that ask together share it.
    const line = this.lineWanted && this.feed.nextTickerLine();
    if (line) {
      this.lineWanted = false;
      out.push({ type: 'line', line });
    }
    return out;
  }
}
