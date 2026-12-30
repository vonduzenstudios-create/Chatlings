import { add, decay, filter, finish, layer, loop, mix, noise, shape, silence, swell, tone, type Rng, type Sound } from './dsp';

/** Small hard wheels on tiles, a tap as large as a house, and what a plughole of that size has to say. */

const TAU = Math.PI * 2;
const click = (r: Rng, hz: number, half: number, sharp = 3) => filter(shape(noise(half * 14, r), (t) => decay(t, half, 0.0005)), 'band', hz, sharp);

/** Wheels roll, and every joint between two tiles is a click. A board has four wheels, so they come in pairs. */
function wheels(r: Rng): Sound {
  const seconds = 6, out = shape(filter(filter(noise(seconds, r), 'low', 1500), 'high', 160), (t) => 0.5 + 0.08 * Math.sin((t * TAU * 5) / seconds));
  for (let at = 0; at < seconds - 0.12; at += 0.092 + r() * 0.012) {
    add(out, click(r, 1500 + r() * 500, 0.004), at, 0.9);
    add(out, click(r, 1250 + r() * 400, 0.004), at + 0.034, 0.6);
  }
  return finish(loop(out, 0.6, 0.8), 0.8, 0);
}

/** Too much water, from too high up. */
function torrent(r: Rng): Sound {
  const seconds = 9, out = shape(filter(noise(seconds, r), 'low', 900), () => 1.2);
  add(out, shape(filter(noise(seconds, r), 'band', 2600, 0.5), (t) => 0.5 + 0.12 * Math.sin((t * TAU * 7) / seconds)), 0, 0.6);
  for (let i = 0; i < 260; i++) { const hz = 170 * 5 ** r(), half = 0.01 + r() * 0.02; add(out, tone(half * 6, (t) => hz * (1 + t * 6), (t) => decay(t, half)), r() * (seconds - 0.3), 0.5 * r()); }
  return loop(out, 1.5, 0.85);
}

/** A valve that hasn't been turned in forty years: it sticks, gives way, and complains about it. */
function tapCreak(r: Rng): Sound {
  const long = 0.75, low = 210 + r() * 60;
  const groan = tone(long, (t) => low * (1 + 0.9 * (t / long) ** 2) * (1 + 0.05 * Math.sin(t * TAU * 23)), (t) => swell(t, 0, long) ** 0.7 * (0.55 + 0.45 * Math.sin(t * TAU * 37)), (p) => (p < 0.35 ? 1 : -0.55));
  return layer(1.5, [filter(groan, 'band', 1100, 1.4), 0, 1], [tone(1.2, () => 96, (t) => decay(t, 0.22, 0.002)), 0.68, 0.9], [click(r, 700, 0.02, 4), 0.68, 2.4]);
}

/** The last of the water goes, and takes some air with it. */
function gurgle(r: Rng): Sound {
  const seconds = 3.6, out = silence(seconds);
  for (let at = 0; at < 2.7; ) {
    const u = at / 2.7, long = mix(0.09, 0.26, u), hz = mix(260, 115, u) * (0.85 + r() * 0.3);
    add(out, tone(long, (t) => hz * (0.7 + 1.1 * (t / long)), (t) => swell(t, 0, long), (p) => Math.sin(p * TAU) + 0.4 * Math.sin(p * TAU * 2)), at, 0.8);
    add(out, filter(shape(noise(long, r), (t) => swell(t, 0, long)), 'band', hz * 4, 3), at, 0.7);
    at += long * (0.75 + r() * 0.35);
  }
  // One long slurp.
  add(out, filter(shape(noise(0.95, r), (t) => swell(t, 0, 0.95) * (0.5 + 0.5 * Math.sin(t * TAU * (21 + t * 16)))), 'band', (t) => mix(500, 2300, t / 0.95), 3), 2.55, 2);
  return out;
}

/** Somebody comes out of a pipe that is only just wide enough. */
const pipePop = (r: Rng): Sound => layer(0.9,
  [tone(0.22, (t) => (120 + r() * 2) * 2 ** (t / 0.13), (t) => decay(t, 0.05, 0.004), (p) => Math.sin(p * TAU) + 0.3 * Math.sin(p * TAU * 2)), 0, 1.2],
  [filter(shape(noise(0.5, r), (t) => decay(t, 0.07, 0.004)), 'band', (t) => mix(700, 2600, t / 0.4), 0.8), 0.05, 0.9]);

/** Into a paddling pool full of foam. */
const foamPlop = (r: Rng): Sound => layer(1.1,
  [tone(0.3, (t) => 150 * 2 ** (-t / 0.12), (t) => decay(t, 0.05, 0.004)), 0, 0.8],
  [shape(filter(noise(1.1, r), 'high', 3600), (t) => swell(t, -0.05, 1.1) * (0.4 + 0.6 * r())), 0.02, 0.45]);

/** All four wheels at once, after a while without any of them. */
const boardLands = (r: Rng): Sound => layer(0.4, [click(r, 420 + r() * 90, 0.016, 4), 0, 3], [click(r, 1900, 0.005, 1.5), 0.004, 1.3], [click(r, 900 + r() * 200, 0.008, 3), 0.03, 1.4], [tone(0.2, (t) => 80 + 110 * 2 ** (-t / 0.02), (t) => decay(t, 0.03, 0.001)), 0, 0.9]);

/** A board on its own, end over end. */
function boardClatter(r: Rng): Sound {
  const out = silence(1.2);
  for (let i = 0, at = 0; i < 6; i++, at += 0.1 + r() * 0.1) {
    add(out, click(r, 480 + r() * 260, 0.018, 5), at, 3 / (1 + i * 0.4));
    add(out, click(r, 2300 + r() * 900, 0.005, 1.4), at + 0.006, 1 / (1 + i * 0.4));
  }
  return out;
}

/** What a judge says. It is a rubber duck, so this is the whole of its vocabulary. */
function verdict(r: Rng): Sound {
  const high = 760 + r() * 160, call = (long: number, up: number) => filter(tone(long, (t) => high * up * (0.82 + 0.3 * Math.sin(Math.min(1, (t / long) * 1.1) * Math.PI)), (t) => swell(t, 0, long) ** 0.5, (p) => (p < 0.28 ? 1 : -0.4)), 'band', 1900, 1.2);
  return layer(0.55, [call(0.13, 1), 0, 0.9], [call(0.24, 1.18), 0.15, 1], [filter(shape(noise(0.3, r), (t) => swell(t, 0, 0.3)), 'band', 2600, 1.5), 0.1, 0.25]);
}

export const SKATE_SOUNDS = {
  boardLands: { versions: 5, make: boardLands },
  boardClatter: { versions: 4, make: boardClatter },
  tapCreak: { versions: 3, make: tapCreak },
  gurgle: { versions: 1, make: gurgle },
  pipePop: { versions: 3, make: pipePop },
  foamPlop: { versions: 3, make: foamPlop },
  verdict: { versions: 3, make: verdict },
};
export const SKATE_LOOPS = { wheels, torrent };
