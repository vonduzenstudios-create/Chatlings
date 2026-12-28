import { makeRng, pick, type Rng } from '../engine/sim/rng';
import { COMMANDS, type ChatInput, type ChatSource, type CommandName } from '../shared';
import { ChatInbox } from './inbox';
import type { ChatMessage } from './message';
import { viewerName } from './viewerNames';

export interface PretendChatOptions {
  /** How many made-up viewers are chatting. Change it later with `setCrowd`. */
  crowd?: number;
  /** How often each made-up viewer types, on average. */
  secondsBetweenMessages?: number;
  /** The same seed gives the same viewers saying the same things. */
  seed?: number;
}

const TICK_MS = 250;
/** How long the crowd keeps answering a rush. */
const RUSH_MS = 45_000;

const COLORS = ['#ff4500', '#1e90ff', '#00c853', '#ff69b4', '#9acd32', '#8a2be2', '#daa520', '#5f9ea0', '#ff7f50', '#2e8b57'];
const TALK = ['lol', 'LETS GOOO', 'where am i on the map', 'is that me by the dock??', 'hi chat', 'the camera found me', 'first time here, what is this', 'need a better hat', 'gg', 'brb food', 'when is the next event', 'that guy has been fishing for 3 hours'];
/** What people get wrong, so testing covers more than tidy input. */
const FUMBLES = ['!fihs', '! fish', '!FISH', '!fish!!', 'fish', 'try !work', '!dance', '!'];
/** Everything a character can be sent to do. */
const ORDERS = (Object.keys(COMMANDS) as CommandName[]).filter((c) => COMMANDS[c].ready && (COMMANDS[c].activity || c === 'arena'));

interface Viewer extends Omit<ChatMessage, 'text'> {
  born: boolean;
}

/**
 * Stands in for Twitch while testing. Type as anyone with `say`, and add a crowd of made-up
 * viewers with `setCrowd`. Every message is read the same way as real chat.
 */
export class PretendChat implements ChatSource {
  /** Called with every message, for showing them somewhere. */
  onMessage?: (message: ChatMessage) => void;

  private readonly inbox = new ChatInbox();
  private readonly rng: Rng;
  private readonly paceMs: number;
  private crowd = 0;
  /** Made the first time each one speaks, so a crowd of 10,000 costs nothing up front. */
  private viewers: Viewer[] = [];
  private timer: ReturnType<typeof setInterval> | undefined;
  private lastTick = 0;
  /** Messages owed by the crowd. Fractions carry over, so small crowds still talk. */
  private owed = 0;
  private rushing: { text: string; until: number } | null = null;

  constructor(options: PretendChatOptions = {}) {
    this.rng = makeRng(options.seed ?? 1);
    this.paceMs = (options.secondsBetweenMessages ?? 180) * 1000;
    this.setCrowd(options.crowd ?? 0);
  }

  start(): void {
    this.stop();
    this.lastTick = Date.now();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  drain(): ChatInput[] {
    return this.inbox.drain();
  }

  /** Sends one message as a named viewer. The same name is always the same viewer. */
  say(name: string, text: string): void {
    const viewer = this.viewer(name);
    if (viewer.name && text.trim()) this.send({ ...viewer, login: viewer.name.toLowerCase(), color: null, text });
  }

  /** The viewer that `say` speaks as for this name. */
  viewer(name: string): { userId: string; name: string } {
    name = name.trim();
    return { userId: `pretend:${name.toLowerCase()}`, name };
  }

  setCrowd(size: number): void {
    this.crowd = Number.isFinite(size) ? Math.max(0, Math.floor(size)) : 0;
  }

  /** Has most of the crowd type the same thing within 45 seconds, as when an event opens. */
  rush(text: string): void {
    this.rushing = { text, until: Date.now() + RUSH_MS };
  }

  private tick(): void {
    const now = Date.now();
    // A page in the background gets few ticks, so limit how much it catches up on.
    const elapsed = Math.min(now - this.lastTick, 2_000);
    this.lastTick = now;
    if (this.rushing && now > this.rushing.until) this.rushing = null;
    const pace = this.rushing ? Math.min(this.paceMs, RUSH_MS) : this.paceMs;
    this.owed += (this.crowd * elapsed) / pace;
    for (; this.owed >= 1; this.owed -= 1) {
      const index = Math.floor(this.rng() * this.crowd);
      const viewer = (this.viewers[index] ??= this.makeViewer(index));
      const { userId, login, name, color } = viewer;
      this.send({ userId, login, name, color, text: this.line(viewer) });
    }
  }

  private line(viewer: Viewer): string {
    if (!viewer.born) {
      viewer.born = true;
      return '!birth';
    }
    if (this.rushing && this.rng() < 0.8) return this.rushing.text;
    const roll = this.rng();
    if (roll < 0.7) return `!${pick(this.rng, ORDERS)}`;
    return pick(this.rng, roll < 0.95 ? TALK : FUMBLES);
  }

  private makeViewer(index: number): Viewer {
    const name = viewerName(index);
    const color = this.rng() < 0.7 ? pick(this.rng, COLORS) : null;
    return { userId: `crowd:${index}`, login: name.toLowerCase(), name, color, born: false };
  }

  private send(message: ChatMessage): void {
    this.inbox.add(message);
    this.onMessage?.(message);
  }
}
