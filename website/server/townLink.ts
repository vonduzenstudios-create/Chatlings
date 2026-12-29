import type { Appearance, ItemId, Slot, TownApi, TypedCode } from '../../src/shared';
import { viewOf, type CharacterView } from '../shared/api';

/** Between two visits to the database: while somebody has the page open, and while nobody does. */
const BUSY_MS = 3_000;
const QUIET_MS = 10_000;
const LONGEST_WAIT_MS = 60_000;
/** Once a code was typed in chat. Short, because somebody is looking at a page that waits for it. */
const HURRY_MS = 1_000;
/** Far more than chat can type in a second. */
const CODES_AT_ONCE = 500;
/** How many characters go along for people who aren't watching, so their page opens with something to show. */
const OTHERS_AT_ONCE = 40;
/** Without someone watching, news of a character can wait this long. */
const OTHERS_EVERY_MS = 5 * 60_000;

export interface TownLinkOptions {
  town: TownApi;
  url: string;
  /** The secret key: it may do anything in the database, so it stays on the computer that runs the town. */
  secretKey: string;
  /** Differs every time the town starts. The database listens to one run at a time. */
  run: string;
  fetch?: typeof fetch;
  log?: (line: string) => void;
}

interface Player {
  userId: string;
  sentAt: number;
  sent: string;
}

/** Something a player wants changed about their character. */
type Wish = { id: number; userId: string } & (
  | { part: 'gear'; slot: Slot; item: ItemId | null }
  | { part: 'appearance'; slot: keyof Appearance; item: string }
);

/**
 * Keeps the online player website up to date, and changes characters the way their players asked there.
 * The town always makes the call, so nothing outside ever has to reach the computer it runs on.
 */
export class TownLink {
  private players = new Map<string, Player>();
  private nextId = 0;
  private watching = new Set<string>();
  /** Wishes granted since the last call that arrived. */
  private done: Wish[] = [];
  /** Codes that were typed in chat since the last call that arrived. */
  private typed = new Map<string, TypedCode>();
  private failures = 0;
  private state = '';
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  /** The round trip under way, or the last one. */
  private trip: Promise<unknown> = Promise.resolve();

  constructor(private options: TownLinkOptions) {}

  start(): void {
    void this.again();
  }

  private async again(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const trip = this.sync();
    this.trip = trip;
    const wait = await trip;
    if (!this.stopped) this.timer = setTimeout(() => void this.again(), this.typed.size && !this.failures ? HURRY_MS : wait);
  }

  /** Opens the page that shows this code, if the character it asked for belongs to the viewer who typed it in chat. */
  openPage(typed: TypedCode): void {
    if (this.typed.size >= CODES_AT_ONCE) return;
    // By who typed it too: a code only works for one player, and must not get lost when somebody else types it.
    this.typed.set(keyOf(typed), typed);
    // While the database is away the next try is planned already, and during a call the next one follows soon.
    if (this.typed.size > 1 || this.failures || !this.timer || this.stopped) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.again(), HURRY_MS);
  }

  /** Resolves when nothing is on its way to the database any more. */
  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.trip;
  }

  /** One round trip. Returns how long to wait before the next one. */
  async sync(now = Date.now()): Promise<number> {
    const { town } = this.options;
    try {
      await this.openPages();
      const chosen = this.choose(now);
      const reply = await this.call<{ busy?: true; watching: string[]; wishes: Wish[] }>('town_sync', {
        characters: Object.fromEntries(chosen.map(({ player, view }) => [player.userId, view])),
        done: this.done.map((w) => w.id),
      });
      this.failures = 0;
      if (reply.busy) {
        this.say('Online website: another town was connected a moment ago. Waiting for it to stop.');
        return QUIET_MS;
      }
      this.say('Online website: connected.');
      for (const { player, news } of chosen) Object.assign(player, { sentAt: now, sent: news });
      this.watching = new Set(reply.watching);
      // The town has the last word: it refuses what a character doesn't own or can't wear there, and looks that don't exist.
      for (const wish of reply.wishes) {
        const id = town.profileOfUser(wish.userId)?.id;
        if (id === undefined) continue;
        if (wish.part === 'appearance') town.restyle(id, wish.slot, wish.item);
        else town.equip(id, wish.slot, wish.item);
      }
      this.done = reply.wishes;
      return this.watching.size ? BUSY_MS : QUIET_MS;
    } catch (error) {
      this.say(`Online website: not reachable, still trying (${error instanceof Error ? error.message : error}).`);
      return Math.min(LONGEST_WAIT_MS, QUIET_MS * 2 ** this.failures++);
    }
  }

  private async openPages(): Promise<void> {
    const codes = [...this.typed.values()];
    if (!codes.length) return;
    // While another town is connected this opens nothing, but that one reads the same chat.
    const { opened = [] } = await this.call<{ busy?: true; opened?: string[] }>('town_pages', { typed: codes });
    for (const code of codes) this.typed.delete(keyOf(code));
    // So that their page has something to show the moment it opens.
    for (const userId of opened) this.watching.add(userId);
  }

  private async call<T>(name: string, body: object): Promise<T> {
    const { url, secretKey, run, fetch: request = fetch } = this.options;
    const response = await request(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      signal: AbortSignal.timeout(15_000),
      headers: { apikey: secretKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ town_run: run, ...body }),
    });
    if (!response.ok) throw new Error(`the database answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
    return response.json() as Promise<T>;
  }

  /** Whose news goes along this time. */
  private choose(now: number) {
    const { town } = this.options;
    // Characters are numbered from 0 without gaps, and none ever leaves.
    for (let profile; (profile = town.profile(this.nextId)); this.nextId++) {
      if (profile.userId !== null) this.players.set(profile.userId, { userId: profile.userId, sentAt: -Infinity, sent: '' });
    }
    // A granted wish must travel with the character it led to, or the page would show the old one for a moment.
    const urgent = new Set([...this.watching, ...this.done.map((w) => w.userId)]);
    const others = [...this.players.values()]
      .filter((p) => !urgent.has(p.userId) && now - p.sentAt >= OTHERS_EVERY_MS)
      .sort((a, b) => a.sentAt - b.sentAt)
      .slice(0, OTHERS_AT_ONCE);
    const first = [...urgent].flatMap((userId) => this.players.get(userId) ?? []);
    return [...first, ...others].flatMap((player) => {
      const view = viewOf(town, player.userId);
      if (!view) return [];
      const news = newsIn(view, now);
      // Nothing to tell. The page itself keeps the clocks running.
      if (news === player.sent) {
        player.sentAt = now;
        return [];
      }
      return [{ player, view: tidy(view), news }];
    });
  }

  private say(line: string): void {
    if (line !== this.state) (this.options.log ?? console.log)(line);
    this.state = line;
  }
}

const keyOf = ({ code, userId }: TypedCode) => `${code} ${userId}`;

/** Everything about a character except the seconds that tick by. */
function newsIn(view: CharacterView, now: number): string {
  const { age: _, sleepsIn, fed, diary, ...rest } = tidy(view);
  /** The minute at which that many seconds are over. */
  const minute = (seconds: number) => Math.round(now / 60_000 + seconds / 60);
  return JSON.stringify([rest, diary.map((d) => d.text), sleepsIn === null ? null : minute(sleepsIn), fed && [fed.boost, minute(fed.left)]]);
}

/** Shorter numbers, which the page can't tell apart from the long ones. */
function tidy(view: CharacterView): CharacterView {
  return {
    ...view,
    age: Math.round(view.age),
    sleepsIn: view.sleepsIn === null ? null : Math.round(view.sleepsIn),
    fed: view.fed && { boost: Math.round(view.fed.boost * 100) / 100, left: Math.round(view.fed.left) },
    skills: view.skills.map((s) => ({ ...s, progress: Math.round(s.progress * 100) / 100 })),
    diary: view.diary.map((d) => ({ ...d, ago: Math.round(d.ago) })),
  };
}
