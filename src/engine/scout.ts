import type { Person, Pose, TownStatus } from './feed';
import type { Moment } from './sim/sim';
import type { TownMessage } from './wire';

/** Something sudden that happens to somebody in an event, whatever event it is. */
export type DeedKind = 'dies' | 'falls' | 'hurt';
export interface Deed { kind: DeedKind; id: number; /** Seconds until it is on screen. Less than 0 once it has been. */ in: number }

/** The little that it takes to tell. */
type Look = Pick<Person, 'pose' | 'health' | 'inEvent' | 'visible'> & { dead: boolean };
export const lookOf = ({ pose, health, inEvent, visible, fade }: Person): Look => ({ pose, health, inEvent, visible, dead: !!fade && !fade.back });

const DOWN = new Set<Pose>(['down', 'out-cold', 'floored', 'tumble', 'slump', 'found', 'bumped', 'dangle', 'swim']);
/** Share of their health that a blow has to cost to be worth a look. */
const HURTS = 0.3;

/** What has just happened to somebody, from how they were and how they are. */
export function deedOf(was: Look, is: Look): DeedKind | null {
  if (!was.visible || !(was.inEvent || is.inEvent)) return null;
  if (is.dead) return was.dead || was.pose === 'down' ? null : 'dies';
  // Whoever dives in does so on purpose.
  if (DOWN.has(is.pose) && !DOWN.has(was.pose) && was.pose !== 'dive' && was.pose !== 'cling') return 'falls';
  return was.health !== null && is.health !== null && was.health - is.health >= HURTS ? 'hurt' : null;
}

/** How long something that has been on screen is kept, in seconds. */
const KEEPS = 2.5;

/**
 * What goes on in the town right now, for cameras that show it some seconds later.
 * It hears everything as soon as it arrives. `due` is the second in which each thing will be on screen.
 */
export class Scout {
  /** The latest news from the town. */
  status: TownStatus | null = null;
  private looks = new Map<number, Look>();
  private happened: { kind: DeedKind; id: number; due: number }[] = [];
  private told: { moment: Moment; due: number }[] = [];

  /** `lead` is how many seconds ahead of the picture it is. */
  constructor(private clock: () => number, readonly lead = 0) {}

  hear(m: TownMessage, due: number) {
    if (m.type === 'status') this.status = m.status;
    if (m.type === 'moments') this.told.push(...m.moments.map((moment) => ({ moment, due })));
    if (m.type === 'people') for (const p of m.people) {
      const is = lookOf(p), was = this.looks.get(p.id), kind = was && deedOf(was, is);
      this.looks.set(p.id, is);
      if (kind) this.happened.push({ kind, id: p.id, due });
    }
    const now = this.clock();
    this.happened = this.happened.filter((d) => d.due > now - KEEPS);
    this.told = this.told.filter((d) => d.due > now);
  }

  /** What will happen to people in an event, or has only just happened, soonest first. */
  get deeds(): Deed[] {
    const now = this.clock();
    return this.happened.filter((d) => d.due > now - KEEPS).map(({ kind, id, due }) => ({ kind, id, in: due - now }));
  }

  /** Moments that are still to come. */
  get moments(): { moment: Moment; in: number }[] {
    const now = this.clock();
    return this.told.filter((d) => d.due > now).map(({ moment, due }) => ({ moment, in: due - now }));
  }
}
