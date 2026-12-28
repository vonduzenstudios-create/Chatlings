import type { Performance, Layer, Played } from './arrange';
import { LEAD, RECORDINGS, type Instrument } from './instruments';

/** Plays performances with the recorded instruments. */

const FILES = import.meta.glob<string>('./samples/*.mp3', { query: '?url', import: 'default', eager: true });
/** Notes are handed to the audio clock this far ahead, so a stutter in the picture never reaches the music. */
const AHEAD = 1.6;
/** How long each kind of note rings on after it ends. */
const HELD_RELEASE = 0.12, RING = 0.45;

export interface Room { ctx: BaseAudioContext; /** Where the music goes, and the way into the echo. */ out: AudioNode; echo: AudioNode }

/** How much of each instrument goes into the echo. */
const WET: Partial<Record<Instrument, number>> = { bass: 0.03, tuba: 0.08, drums: 0.1, strings: 0.35, choir: 0.45, horns: 0.4, trumpet: 0.3, celesta: 0.35, harp: 0.3, bells: 0.4, vibraphone: 0.22, flute: 0.3 };

export class Orchestra {
  private loaded = new Map<Instrument, Promise<AudioBuffer>>();
  private buffers = new Map<Instrument, AudioBuffer>();

  /** Two orchestras in different rooms can share their recordings. */
  constructor(readonly room: Room, share?: Orchestra) {
    if (share) ({ loaded: this.loaded, buffers: this.buffers } = share);
  }

  /** Fetches the recordings that a performance needs. */
  async prepare(p: Performance): Promise<void> {
    await Promise.all([...new Set(p.notes.map((n) => n.by))].map((by) => this.load(by)));
  }

  private load(by: Instrument) {
    let loading = this.loaded.get(by);
    if (!loading) {
      loading = fetch(FILES[`./samples/${by}.mp3`]).then((r) => {
        if (!r.ok) throw new Error(`${by}: ${r.status}`);
        return r.arrayBuffer();
      }).then((data) => this.room.ctx.decodeAudioData(data)).then((buffer) => {
        this.buffers.set(by, buffer);
        return buffer;
      });
      // Try again next time if the page could not be reached.
      loading.catch(() => this.loaded.delete(by));
      this.loaded.set(by, loading);
    }
    return loading;
  }

  /** Plays one note, `when` on the audio clock. */
  strike(n: Played, when: number, into: AudioNode) {
    const buffer = this.buffers.get(n.by);
    if (!buffer) return;
    const { ctx } = this.room;
    const { notes, slot, gain, held } = RECORDINGS[n.by];
    let k = 0;
    for (let i = 1; i < notes.length; i++) if (Math.abs(notes[i] - n.pitch) < Math.abs(notes[k] - n.pitch)) k = i;
    const rate = n.by === 'drums' ? 1 : 2 ** ((n.pitch - notes[k]) / 12);
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate });
    const level = gain * n.level;
    const volume = new GainNode(ctx, { gain: held ? 0 : level });
    const longest = (slot - LEAD) / rate - 0.02;
    const ring = n.by === 'drums' ? longest : Math.min(longest, n.length + (held ? HELD_RELEASE : RING));
    if (held) {
      volume.gain.setValueAtTime(0, when);
      volume.gain.linearRampToValueAtTime(level, when + 0.025);
    }
    if (n.by !== 'drums') {
      const release = held ? HELD_RELEASE : RING;
      const from = Math.max(when + 0.03, when + ring - release);
      volume.gain.setValueAtTime(level, from);
      volume.gain.linearRampToValueAtTime(0, from + release);
    }
    source.connect(volume).connect(into);
    source.start(when, k * slot + LEAD, ring * rate);
    source.onended = () => volume.disconnect();
  }
}

/** A volume that applies to a sound and its echo alike. */
class Fader {
  readonly dry: GainNode;
  readonly wet: GainNode;
  constructor(ctx: BaseAudioContext, into: { dry: AudioNode; wet: AudioNode }, level = 1) {
    this.dry = new GainNode(ctx, { gain: level });
    this.wet = new GainNode(ctx, { gain: level });
    this.dry.connect(into.dry);
    this.wet.connect(into.wet);
  }
  /** At once, at a moment on the audio clock. */
  at(when: number, level: number) { for (const g of [this.dry, this.wet]) g.gain.setValueAtTime(level, when); }
  glide(to: number, now: number, seconds: number) { for (const g of [this.dry, this.wet]) glide(g.gain, to, now, seconds); }
  disconnect() { this.dry.disconnect(); this.wet.disconnect(); }
}

/** One performance under way. */
export class Playing {
  private next = 0;
  private strips = new Map<string, AudioNode>();
  private layers = new Map<Layer, Fader>();
  private master: Fader;
  private stopAt = Infinity;
  /** How fast it is played, compared with how it was written. */
  private pace = 1;

  constructor(private orchestra: Orchestra, readonly performance: Performance, private starts: number, level = 1) {
    const { ctx, out, echo } = orchestra.room;
    this.master = new Fader(ctx, { dry: out, wet: echo }, level);
  }

  /** On the audio clock. If the pace has changed, this is when it would have started at the present one. */
  get startsAt() { return this.starts; }
  get endsAt() { return this.starts + this.performance.seconds / this.pace; }

  /** Faster or slower from here on. Notes that have been handed over already stay where they are. */
  setPace(pace: number, ahead = AHEAD) {
    const from = Math.max(this.starts, this.orchestra.room.ctx.currentTime + ahead);
    this.starts = from - ((from - this.starts) * this.pace) / pace;
    this.pace = pace;
  }

  private layer(name: Layer): Fader {
    let layer = this.layers.get(name);
    if (!layer) this.layers.set(name, (layer = new Fader(this.orchestra.room.ctx, this.master)));
    return layer;
  }

  /** Each instrument keeps its own place from left to right. */
  private strip(n: Played): AudioNode {
    const key = `${n.layer} ${n.by} ${n.pan}`;
    let strip = this.strips.get(key);
    if (!strip) {
      const { ctx } = this.orchestra.room;
      const layer = this.layer(n.layer);
      this.strips.set(key, (strip = new StereoPannerNode(ctx, { pan: n.pan })));
      strip.connect(layer.dry);
      strip.connect(new GainNode(ctx, { gain: WET[n.by] ?? 0.18 })).connect(layer.wet);
    }
    return strip;
  }

  /** Hand over the notes that are coming up. Call a few times a second. False once everything has been played. */
  update(ahead = AHEAD): boolean {
    const { ctx } = this.orchestra.room;
    const { notes } = this.performance;
    const now = ctx.currentTime;
    for (; this.next < notes.length; this.next++) {
      const n = notes[this.next];
      const when = this.starts + n.at / this.pace;
      if (when > now + ahead || when > this.stopAt) break;
      // After a long stall, skip what was missed instead of playing it all at once.
      if (when < now - 0.05) continue;
      this.orchestra.strike(n, Math.max(when, now), this.strip(n));
    }
    if (now < Math.min(this.endsAt + 3, this.stopAt)) return true;
    this.master.disconnect();
    return false;
  }

  /** Turn some of the parts up or down. */
  setLayers(levels: Partial<Record<Layer, number>>, seconds = 1) {
    for (const [name, level] of Object.entries(levels) as [Layer, number][]) this.layer(name).glide(level, this.orchestra.room.ctx.currentTime, seconds);
  }

  fadeOut(seconds: number) {
    const now = this.orchestra.room.ctx.currentTime;
    if (this.stopAt < now + seconds) return;
    this.stopAt = now + seconds;
    this.master.glide(0, now, seconds);
  }

  /** Lift the needle: silence from one moment to the next. */
  cut(when: number) {
    if (this.stopAt <= when) return;
    this.stopAt = when;
    this.master.at(when, 0);
  }

  /** The needle sticks, and then it plays on. */
  skip(from: number, until: number, level: number) {
    this.master.at(from, 0);
    this.master.at(until, level);
  }

  get stopping() { return this.stopAt < Infinity; }
}

/** From wherever it is now to a new value, without a click. */
export function glide(param: AudioParam, to: number, now: number, seconds: number) {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(to, now + seconds);
}
