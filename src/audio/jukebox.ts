import type { Scene } from '../engine';
import type { BrawlStatus } from '../engine/feed';
import { arrange, arrangeStinger, type Performance } from './band/arrange';
import { drumPitch, type Drum } from './band/instruments';
import { Orchestra, Playing } from './band/player';
import { parseNotes } from './band/theory';
import { TIPTOE, TUNES, type StingerId, type Tune } from './band/tunes';
import type { Desk } from './desk';

/** Decides what the band plays: a tune for the hour of the day, silence now and then, and each event's own music. */

/** What the music is about. Changing from one to another fades the old music out. */
export type Mood =
  | { kind: 'town' }
  /** The last seconds before an event, and the moment after a knockout. No music, so that they can be heard. */
  | { kind: 'hush' }
  | { kind: 'event'; tune: Tune['when']; part: 'whole' | 'waiting' | 'last-two' };

/** Which events have music of their own, by the command that joins them. */
const EVENT_TUNES: Record<string, Tune['when']> = { '!fish': 'derby', '!train': 'dojo', '!work': 'market', '!arena': 'arena', '!melee': 'arena', '!duel': 'arena', '!mine': 'gold-rush', '!chop': 'timber', '!hide': 'hide', '!defend': 'beast', '!cheese': 'cheese', '!race': 'cheese', '!triathlon': 'cheese', '!bulls': 'cheese', '!gauntlet': 'cheese', '!ice': 'ice', '!chairs': 'chairs', '!tomato': 'cheese', '!balloon': 'cheese', '!snowball': 'cheese', '!statues': 'statues', '!pull': 'pull', '!shred': 'skate', '!cookoff': 'cookoff' };
/** Seconds before an event that the town's music leaves. */
export const HUSH = 8;
/** Between two tunes, the town is left to its own sounds for this many seconds. */
const GAP: [number, number] = [7, 16];
/** How much faster the record turns when somebody has wound it up. That makes it two semitones higher. */
const WOUND = 2 ** (2 / 12);
/** By measurement: as loud as any other event's tune. */
const RECORD = 0.86;
/** Games in which people drop out one by one. For the last two, only the pulse is left. */
const THINS = new Set(['hide', 'ice', 'tomato']);
/** Tunes don't come back until this many others have been played. */
const REST = 6;

/** The street fight that the main camera is on, if it is on one. */
export const brawlOf = ({ shot, status }: Pick<Scene, 'shot' | 'status'>): BrawlStatus | null =>
  (shot.kind.startsWith('brawl') && status.brawls.find((b) => b.ids.every((id) => shot.subjects.includes(id)))) || null;

/** While the town goes about its business. A street fight or a fight at sea has music as long as the camera is on it. */
function townMood(scene: Pick<Scene, 'shot' | 'status'>): Mood {
  const { fight } = scene.status.sea;
  if (fight && scene.shot.kind.startsWith('sea-')) return fight.phase === 'over' ? { kind: 'hush' } : { kind: 'event', tune: 'sea', part: fight.phase === 'fight' ? 'whole' : 'waiting' };
  const brawl = brawlOf(scene);
  if (!brawl) return { kind: 'town' };
  return brawl.phase === 'over' ? { kind: 'hush' } : { kind: 'event', tune: 'brawl', part: brawl.phase === 'fight' ? 'whole' : 'waiting' };
}

export function moodOf(scene: Pick<Scene, 'status' | 'time' | 'shot'>): Mood {
  const { status, time } = scene;
  const { event, battle, game } = status;
  if (!event) return townMood(scene);
  if (battle) {
    if (battle.phase === 'drop') return { kind: 'event', tune: 'arena', part: 'waiting' };
    if (battle.phase === 'fight') return { kind: 'event', tune: 'arena', part: battle.left <= 2 ? 'last-two' : 'whole' };
    if (battle.phase !== 'entries') return { kind: 'hush' };
  }
  // Musical chairs and statues stop and start a record of their own, and a winner has a fanfare.
  if (game && (game.stage === 'won' || (game.stage === 'playing' && (game.id === 'chairs' || game.id === 'statues')))) return { kind: 'hush' };
  const startsIn = event.startsAt - time;
  if (startsIn > HUSH) return townMood(scene);
  // The fanfare that opens the event needs its moment too.
  if (startsIn > -3.6 || battle) return { kind: 'hush' };
  // The band may start, but the tune waits for the cheese.
  if (game?.id === 'cheese' && (game.part === 'land' || game.part === 'ready')) return { kind: 'event', tune: 'cheese', part: 'waiting' };
  if (game?.id === 'pull' && (game.part === 'line-up' || game.part === 'ready')) return { kind: 'event', tune: 'pull', part: 'waiting' };
  // Everybody holds their breath: on the edge, when the tap creaks, and on the way down from the tower.
  if (game?.id === 'skate' && game.part === 'tap') return { kind: 'hush' };
  if (game?.id === 'skate' && /^(wake|ready|lift|drop-|air-)/.test(game.part)) return { kind: 'event', tune: 'skate', part: 'waiting' };
  if (game?.id === 'cookoff' && game.part === 'rise') return { kind: 'event', tune: 'cookoff', part: 'waiting' };
  // He wants silence while he eats.
  if (game?.id === 'cookoff' && (game.part === 'stop' || game.part === 'judge')) return { kind: 'hush' };
  if (game?.id === 'hide' && game.part === 'count') return { kind: 'event', tune: 'hide', part: 'waiting' };
  const lastTwo = game?.stage === 'playing' && THINS.has(game.id) && game.left <= 2 && game.entered > 2;
  return { kind: 'event', tune: EVENT_TUNES[event.command] ?? 'market', part: lastTwo ? 'last-two' : 'whole' };
}

export class Jukebox {
  /** What is playing, for whoever wants to know. */
  title: string | null = null;
  private orchestra: Orchestra;
  private stingers: Orchestra;
  private playing: Playing[] = [];
  private current: Playing | null = null;
  private mood: Mood = { kind: 'town' };
  private night = 0;
  private played: string[] = [];
  /** On the audio clock: when the town may have its next tune. */
  private nextAt = 0;
  private busy = false;
  /** Times the event's tune has gone round. */
  private round = 0;
  private ready = new Map<StingerId, Performance>();
  private pace = 1;

  /** The record in musical chairs or statues, and where in it the needle was lifted. */
  private record: { performance: Performance; playing: Playing | null; from: number; wound: boolean } | null = null;
  private gramophone: Orchestra;

  constructor(private desk: Desk, private random: () => number = Math.random) {
    const { ctx } = desk;
    this.orchestra = new Orchestra({ ctx, out: desk.into('music'), echo: desk.echo });
    this.stingers = new Orchestra({ ctx, out: desk.into('moments'), echo: desk.townEcho }, this.orchestra);
    // A large brass horn makes everything narrow and proud. It has no echo, because the silence has to be sudden.
    const horn = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 260 });
    horn.connect(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1300, gain: 5, Q: 0.8 })).connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 5200 })).connect(desk.into('music'));
    this.gramophone = new Orchestra({ ctx, out: horn, echo: new GainNode(ctx, { gain: 0 }) }, this.orchestra);
    this.nextAt = ctx.currentTime + 1.5;
  }

  // --- The record player --------------------------------------------------

  /** Fetches a new record. Do this a while before it has to play. */
  async layOn(id: Tune['when'] = 'chairs') {
    const tune = TUNES.find((t) => t.when === id)!;
    const performance = arrange(tune, { random: this.random, choruses: 3, intro: 0, full: true });
    this.record = { performance, playing: null, from: 0, wound: false };
    try {
      await this.gramophone.prepare(performance);
    } catch (error) {
      console.warn('The record is missing', error);
    }
  }

  /** Puts the needle where it was lifted, at the start of that bar. `wound` is for the last round: faster, and so higher. */
  needleDown(wound: boolean) {
    const { record } = this;
    if (!record || record.playing) return;
    const tune = TUNES.find((t) => t.id === record.performance.id)!;
    if (wound && !record.wound) record.performance = arrange({ ...tune, bpm: tune.bpm * WOUND }, { random: this.random, choruses: 3, shift: 2, intro: 0, full: true });
    if (wound !== record.wound) record.from = 0;
    record.wound = wound;
    const bar = (tune.bar * 60) / (tune.beat * tune.bpm * (wound ? WOUND : 1));
    const from = record.from + 20 > record.performance.seconds ? 0 : Math.floor(record.from / bar + 0.01) * bar;
    record.playing = new Playing(this.gramophone, record.performance, this.desk.ctx.currentTime + 0.06 - from, RECORD);
    this.playing.push(record.playing);
    this.title = tune.title;
  }

  /** It stops dead, some seconds from now. */
  needleUp(wait: number) {
    const { record } = this;
    if (!record?.playing) return;
    const when = this.desk.ctx.currentTime + wait;
    record.playing.cut(when);
    record.from = when - record.playing.startsAt;
    record.playing = null;
    this.title = null;
  }

  /** It sticks between two moments, in seconds from now. */
  needleSticks(from: number, until: number) {
    const { currentTime } = this.desk.ctx;
    this.record?.playing?.skip(currentTime + from, currentTime + until, RECORD);
  }

  /** After the game, or when the camera has moved on. */
  putAway() {
    this.record?.playing?.fadeOut(0.5);
    this.record = null;
  }

  // --- The band -----------------------------------------------------------

  set(mood: Mood, night: number) {
    this.night = night;
    const before = this.mood;
    this.mood = mood;
    const same = before.kind === mood.kind && (mood.kind !== 'event' || (before.kind === 'event' && before.tune === mood.tune));
    if (!same) {
      this.pace = 1;
      this.current?.fadeOut(mood.kind === 'hush' ? 5 : 1.6);
      this.current = null;
      this.title = null;
      // After an event the town takes a breath.
      this.nextAt = this.desk.ctx.currentTime + (mood.kind === 'town' ? 12 : 0);
    } else if (mood.kind === 'event' && before.kind === 'event' && before.part !== mood.part) this.balance(1.2);
  }

  /** The melody waits for a fight to begin, and in the arena it stands aside for the last two. */
  private balance(seconds: number) {
    if (this.mood.kind !== 'event') return;
    const { part } = this.mood;
    this.current?.setLayers(part === 'whole' ? { tune: 1, colour: 1, backing: 1, bass: 1, beat: 1 } : part === 'waiting' ? { tune: 0, colour: 0, backing: 0.8, bass: 0.6, beat: 0.5 } : { tune: 0, colour: 0, backing: 0.9, bass: 0.35, beat: 0.75 }, seconds);
  }

  /** How fast an event's tune goes. It goes back to normal with the next mood. */
  hurry(pace: number) {
    if (Math.abs(pace - this.pace) < 0.02) return;
    this.pace = pace;
    if (this.mood.kind === 'event') this.current?.setPace(pace);
  }

  /** Call a few times a second. */
  update() {
    this.playing = this.playing.filter((p) => p.update());
    const now = this.desk.ctx.currentTime;
    const { mood } = this;
    if (this.busy || mood.kind === 'hush') return;
    if (mood.kind === 'town') {
      if (this.current && now >= this.current.endsAt) {
        this.current = null;
        this.title = null;
        this.nextAt = now + GAP[0] + this.random() * (GAP[1] - GAP[0]);
      }
      if (!this.current && now >= this.nextAt) void this.start(this.choose(), now);
      return;
    }
    // An event's music goes round for as long as the event does. The next round is lined up early.
    if (!this.current) void this.start(TUNES.find((t) => t.when === mood.tune)!, now);
    else if (now > this.current.endsAt - 3) void this.start(TUNES.find((t) => t.when === mood.tune)!, this.current.endsAt, true);
  }

  private choose(): Tune {
    const when = this.night > 0.5 ? 'night' : 'day';
    const tunes = TUNES.filter((t) => t.when === when);
    const fresh = tunes.filter((t) => !this.played.slice(0, Math.min(REST, tunes.length - 1)).includes(t.id));
    return fresh[Math.floor(this.random() * fresh.length)];
  }

  private async start(tune: Tune, at: number, again = false) {
    this.busy = true;
    const { mood } = this;
    const event = mood.kind === 'event';
    const p = arrange(tune, event
      ? { random: this.random, choruses: 1, round: (this.round = again ? this.round + 1 : 0), intro: again ? 0 : 2, full: true }
      : { random: this.random, choruses: tune.bar === 6 && tune.beat === 2 ? 3 : 2, shift: Math.floor(this.random() * 5) - 2, ending: true });
    try {
      await this.orchestra.prepare(p);
    } catch (error) {
      console.warn('The band could not play', error);
      this.nextAt = this.desk.ctx.currentTime + 10;
      return;
    } finally {
      this.busy = false;
    }
    // Things may have moved on while the recordings were on their way.
    if (this.mood.kind !== mood.kind || (this.mood.kind === 'event' && mood.kind === 'event' && this.mood.tune !== mood.tune)) return;
    this.current = new Playing(this.orchestra, p, Math.max(at, this.desk.ctx.currentTime + 0.1), event ? (tune.when === 'brawl' ? 0.72 : 1.15) : 1);
    if (event && this.pace !== 1) this.current.setPace(this.pace, 0);
    this.balance(0.01);
    this.playing.push(this.current);
    this.title = tune.title;
    if (!event) this.played.unshift(tune.id);
    this.played.length = Math.min(this.played.length, REST);
  }

  /** Fetch the short pieces ahead of time, because they have to come exactly when they are needed. */
  async rehearse(ids: StingerId[]) {
    for (const id of ids) {
      const p = arrangeStinger(id);
      await this.stingers.prepare(p);
      this.ready.set(id, p);
    }
  }

  /** Plays a short piece, some seconds from now. Gives back how long it lasts, or 0 if the band isn't ready. */
  sting(id: StingerId, level = 1, wait = 0): number {
    const p = this.ready.get(id);
    if (!p) return 0;
    this.playing.push(new Playing(this.stingers, p, this.desk.ctx.currentTime + 0.03 + wait, level));
    return p.seconds;
  }

  /** The next note of the tiptoeing tune. */
  pluck(step: number) {
    const note = TIPTOE[step % TIPTOE.length];
    if (note !== '-') this.stingers.strike({ at: 0, length: 0.4, by: 'pizzicato', pitch: parseNotes(note, null)[0].pitch, level: 0.55, layer: 'tune', pan: 0 }, this.desk.ctx.currentTime + 0.01, this.desk.into('moments'));
  }

  drum(name: Drum, level: number) {
    this.stingers.strike({ at: 0, length: 1, by: 'drums', pitch: drumPitch(name), level, layer: 'beat', pan: 0 }, this.desk.ctx.currentTime + 0.01, this.desk.into('moments'));
  }
}
