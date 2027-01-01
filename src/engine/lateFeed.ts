import { Mirror } from './mirror';
import type { Sim } from './sim/sim';
import { Teller } from './teller';
import type { PageMessage, TownMessage } from './wire';

/** As often as the town program does it. */
const CHANGES_EVERY = 0.1, STATUS_EVERY = 0.5;

/** A town inside this page, shown some seconds late, in the same way as one that runs in its own program. */
export class LateFeed extends Mirror {
  private teller: Teller;
  private now: { seconds: number };
  private changesAt = 0;
  private statusAt = 0;
  private pace = 1;

  constructor(sim: Sim, delay: number) {
    const now = { seconds: 0 };
    super(delay, () => now.seconds);
    this.now = now;
    this.teller = new Teller(sim);
    this.tell({ type: 'hello', run: 'here', rate: 1, time: sim.time });
    for (const m of this.teller.everything()) this.tell(m);
  }

  /** Call after the town has moved on by `passed` seconds of its own in `dt` real ones. Returns the game time that passed on screen. */
  pass(dt: number, passed: number): number {
    const { now } = this, rate = dt ? passed / dt : this.pace;
    now.seconds += dt;
    if (Math.abs(rate - this.pace) > 1e-6) this.tell({ type: 'rate', rate: (this.pace = rate) });
    if (now.seconds >= this.changesAt) {
      this.changesAt = now.seconds + CHANGES_EVERY - 1e-6;
      for (const m of this.teller.changes()) this.tell(m);
    }
    if (now.seconds >= this.statusAt) {
      this.statusAt = now.seconds + STATUS_EVERY - 1e-6;
      this.tell(this.teller.status());
    }
    return this.update(dt);
  }

  /** As a copy, because the town goes on changing what it has told about. */
  private tell(m: TownMessage | ArrayBuffer) { this.receive(m instanceof ArrayBuffer ? m : (JSON.parse(JSON.stringify(m)) as TownMessage)); }

  protected startAfresh() {}

  protected send(m: PageMessage) {
    if (m.type === 'want-line') this.teller.wantLine();
    return true;
  }
}
