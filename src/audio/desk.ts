import { glide } from './band/player';
import { RATE } from './effects/dsp';
import { gainOf, type Mix } from './mix';

/** The mixing desk: everything that makes a sound goes through one of its three channels. */

export type Channel = 'music' | 'town' | 'moments';
const CHANNELS: Channel[] = ['music', 'town', 'moments'];
/** Set by measurement: with the default volumes, a town tune comes out at about -23 LUFS and a winner's fanfare at -18. */
const TRIM = { music: 1.8, town: 1, moments: 1.7 };

export class Desk {
  private volumes: Record<Channel, GainNode>;
  private all: GainNode;
  /** Everything, as the audience hears it. */
  readonly out: GainNode;
  /** For the music only: it makes room when something more important is going on. */
  private room: GainNode;
  readonly echo: GainNode;
  /** The same echo, for the town: further off sounds have more of it. */
  readonly townEcho: GainNode;
  private musicEcho: GainNode;

  constructor(readonly ctx: BaseAudioContext, mix: Mix) {
    const gain = (value = 1) => new GainNode(ctx, { gain: value });
    // The last stop holds down sudden pile-ups, so that the loudest moments peak at about -8 dB. OBS's meter
    // turns red at -9. Browsers make a compressor's whole output louder to make up for what it takes away (by about 8 dB with
    // these settings), and `out` takes most of that off again.
    const limit = new DynamicsCompressorNode(ctx, { threshold: -14, knee: 4, ratio: 20, attack: 0.001, release: 0.12 });
    this.out = gain(0.65);
    this.all = gain();
    this.all.connect(limit).connect(this.out).connect(ctx.destination);
    this.volumes = { music: gain(), town: gain(), moments: gain() };
    for (const c of CHANNELS) this.volumes[c].connect(this.all);

    this.room = gain();
    this.room.connect(this.volumes.music);
    this.echo = gain();
    this.musicEcho = gain(0.9);
    this.echo.connect(hall(ctx, 1.9, 5200)).connect(this.musicEcho).connect(this.room);
    this.townEcho = gain();
    this.townEcho.connect(hall(ctx, 1.1, 3600)).connect(this.volumes.town);
    this.set(mix);
  }

  set(mix: Mix) {
    const now = this.ctx.currentTime;
    glide(this.all.gain, gainOf(mix.all) * MAKE_UP, now, 0.05);
    for (const c of CHANNELS) glide(this.volumes[c].gain, gainOf(mix[c]) * TRIM[c], now, 0.05);
  }

  /** Where each channel's sounds go in. */
  into(channel: Channel): AudioNode { return channel === 'music' ? this.room : this.volumes[channel]; }

  /** Turns the music down for a while. */
  duck(level: number, seconds: number) {
    const now = this.ctx.currentTime, { gain } = this.room;
    glide(gain, level, now, 0.25);
    gain.setValueAtTime(level, now + Math.max(0.3, seconds));
    gain.linearRampToValueAtTime(1, now + Math.max(0.3, seconds) + 1.8);
  }
}

/** Undoes what the default volume takes away, so that the numbers on the sliders stay easy to read. */
const MAKE_UP = 1 / gainOf(80);

/** The sound of a pleasant room: noise that dies away and loses its brightness as it goes. */
function hall(ctx: BaseAudioContext, seconds: number, brightness: number): ConvolverNode {
  const length = Math.round(seconds * ctx.sampleRate);
  const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: ctx.sampleRate });
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      const u = i / length;
      const open = 1 - Math.exp((-2 * Math.PI * brightness * (1 - 0.75 * u)) / ctx.sampleRate);
      smooth += ((Math.random() * 2 - 1) - smooth) * open;
      data[i] = smooth * Math.min(1, i / (0.012 * ctx.sampleRate)) * (1 - u) ** 3.2;
    }
  }
  return new ConvolverNode(ctx, { buffer });
}

/** Turns samples into something the browser can play. */
export function toBuffer(samples: Float32Array<ArrayBuffer>): AudioBuffer {
  const buffer = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate: RATE });
  buffer.copyToChannel(samples, 0);
  return buffer;
}
