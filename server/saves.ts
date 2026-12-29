import type { SavedCharacter, SavedTown } from '../src/engine/sim/save';
import { isTester } from '../src/engine/sim/character';
import type { Sim } from '../src/engine/sim/sim';

const SAVE_EVERY_MS = 30_000;
const RETRY_MS = 5_000;
/** A closing window leaves about ten seconds, and the website link may have used two of them. */
const CLOSE_WITHIN_MS = 6_000;
/** How many characters are looked at, or fetched, at once. Keeps the town moving while a big crowd is saved. */
const PAGE = 250;
/** The save that isn't a character: how long the town has existed, and whatever belongs to all of it. */
const TOWN_KEY = 'town';

export interface TownSavesOptions {
  sim: Sim;
  url: string;
  secretKey: string;
  /** Differs every time the town starts. */
  run: string;
  fetch?: typeof fetch;
  log?: (line: string) => void;
  wait?: (ms: number) => Promise<unknown>;
}

/** Keeps the characters in the database while the town is off. The rules on the other side are in supabase/migrations. */
export class TownSaves {
  /** What the database holds of each character, by their number in the town. */
  private saved: string[] = [];
  private state = '';
  private timer: NodeJS.Timeout | undefined;
  private busy: Promise<boolean> = Promise.resolve(true);
  private closed = false;
  private replaced = () => {};

  constructor(private options: TownSavesOptions) {}

  /** Brings everybody back. Keeps trying until it has them all, because a town that opens without them would overwrite them. */
  async load(): Promise<void> {
    const { sim, wait = (ms) => new Promise((done) => setTimeout(done, ms)) } = this.options;
    for (;;) {
      try {
        const saves = await this.fetchAll();
        if (saves) {
          sim.restoreTown((saves.get(TOWN_KEY) ?? {}) as Partial<SavedTown>);
          saves.delete(TOWN_KEY);
          sim.restore(saves as Map<string, Partial<SavedCharacter>>);
          const players = [...saves.keys()].filter((key) => sim.byUser.has(key)).length;
          this.say(`Saved characters: ${players.toLocaleString('en')} ${players === 1 ? 'player is' : 'players are'} back in town.`);
          return;
        }
        this.say('Saved characters: this town was running a moment ago. Waiting to be sure that it has stopped.');
      } catch (error) {
        this.say(`Saved characters: not reachable. The town opens as soon as they are here (${told(error)}).`);
      }
      await wait(RETRY_MS);
    }
  }

  /** Saves every half minute from now on. `replaced` is called if another town has taken over. */
  start(replaced: () => void): void {
    this.replaced = replaced;
    const again = async () => {
      await this.save();
      if (!this.closed) this.timer = setTimeout(again, SAVE_EVERY_MS);
    };
    void again();
  }

  /** Saves whoever has changed. Returns whether everything arrived; what didn't goes along next time. */
  save(): Promise<boolean> {
    return (this.busy = this.busy.then(() => this.saveAll(false)));
  }

  /** One last save, which also lets the next town start at once. */
  async close(): Promise<boolean> {
    this.closed = true;
    clearTimeout(this.timer);
    const last = this.busy.then(() => this.saveAll(true));
    return Promise.race([last, new Promise<false>((done) => setTimeout(done, CLOSE_WITHIN_MS, false))]);
  }

  private async fetchAll(): Promise<Map<string, unknown> | null> {
    const all = new Map<string, unknown>();
    for (let after: string | null = ''; after !== null; ) {
      const page: { busy?: true; saves: Record<string, unknown>; last: string | null } = await this.call('town_load', { after_key: after, how_many: PAGE });
      if (page.busy) return null;
      for (const [key, data] of Object.entries(page.saves)) all.set(key, data);
      after = page.last;
    }
    return all;
  }

  private async saveAll(closing: boolean): Promise<boolean> {
    const { sim } = this.options;
    try {
      // The last page is never full, so there is always one to carry the town itself.
      for (let from = 0, more = true; more; from += PAGE) {
        more = from + PAGE <= sim.characters.length;
        const changed: { id: number; text: string }[] = [];
        const saves: Record<string, unknown> = {};
        for (let id = from; id < Math.min(from + PAGE, sim.characters.length); id++) {
          if (isTester(sim.characters[id])) continue;
          const { key, data } = sim.save(id);
          const text = JSON.stringify(data);
          if (text === this.saved[id]) continue;
          changed.push({ id, text });
          saves[key] = data;
        }
        if (!more) saves[TOWN_KEY] = sim.saveTown();
        else if (!changed.length) continue;
        const reply = await this.call('town_save', { saves, closing: closing && !more });
        if (reply.replaced) {
          this.closed = true;
          this.replaced();
          return false;
        }
        for (const { id, text } of changed) this.saved[id] = text;
      }
      this.say('Saved characters: every change is kept, twice a minute.');
      return true;
    } catch (error) {
      this.say(`Saved characters: the database is not reachable, still trying (${told(error)}).`);
      return false;
    }
  }

  private async call(name: string, body: object) {
    const { url, secretKey, run, fetch: request = fetch } = this.options;
    const response = await request(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      signal: AbortSignal.timeout(15_000),
      headers: { apikey: secretKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ town_run: run, ...body }),
    });
    if (!response.ok) throw new Error(`the database answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
    return response.json();
  }

  private say(line: string): void {
    if (line !== this.state) (this.options.log ?? console.log)(line);
    this.state = line;
  }
}

const told = (error: unknown) => (error instanceof Error ? error.message : String(error));
