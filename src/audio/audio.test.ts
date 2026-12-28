import { describe, expect, it } from 'vitest';
import type { TownStatus } from '../engine/feed';
import { makeRng } from '../engine/sim/rng';
import { CLIPS } from '../models/people/clips';
import type { Clip } from '../shared';
import { LOOPS, makeLoop, makeOneShot, ONE_SHOTS, type LoopName, type OneShot } from './effects/library';
import { babble, grunt, shout, sob, timber, voiceOf } from './effects/voices';
import { moodOf } from './jukebox';
import { DEFAULT_MIX, parseMix } from './mix';
import { CUES, groundUnder, soundOf } from './town';

const loudest = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const sound = (s: Float32Array) => {
  expect(s.every(Number.isFinite)).toBe(true);
  expect(loudest(s)).toBeGreaterThan(0.3);
  expect(loudest(s)).toBeLessThanOrEqual(0.91);
};

describe('sounds made from scratch', () => {
  it('are loud enough, never too loud, and end in silence', () => {
    const r = makeRng(4);
    for (const name of Object.keys(ONE_SHOTS) as OneShot[])
      for (let v = 0; v < ONE_SHOTS[name].versions; v++) {
        const s = makeOneShot(name, r, v);
        sound(s);
        expect(Math.abs(s.at(-1)!), name).toBeLessThan(0.01);
      }
  });

  it('go round without a click', () => {
    const r = makeRng(4);
    for (const name of Object.keys(LOOPS) as LoopName[]) {
      const s = makeLoop(name, r);
      sound(s);
      let step = 0;
      for (let i = 1; i < s.length; i++) step = Math.max(step, Math.abs(s[i] - s[i - 1]));
      expect(Math.abs(s[0] - s.at(-1)!), name).toBeLessThanOrEqual(step);
    }
  });

  it('give everybody a voice of their own, for life', () => {
    expect(voiceOf(12)).toEqual(voiceOf(12));
    expect(new Set(Array.from({ length: 50 }, (_, i) => voiceOf(i).pitch.toFixed(1))).size).toBeGreaterThan(45);
    const r = makeRng(1);
    for (const mood of ['calm', 'cross', 'happy'] as const) sound(babble(voiceOf(3), mood, r));
    sound(shout(voiceOf(5), r));
    sound(sob(voiceOf(6), r));
    sound(timber(voiceOf(7), r));
    for (const kind of ['effort', 'ouch', 'down', 'hey'] as const) sound(grunt(voiceOf(8), kind, r));
  });
});

describe('what goes with the picture', () => {
  it('follows the animations', () => {
    for (const [clip, cues] of Object.entries(CUES) as [Clip, NonNullable<(typeof CUES)[Clip]>][]) {
      expect(cues.every, clip).toBe(CLIPS[clip].seconds);
      for (const [at] of cues.at) expect(at).toBeLessThan(cues.every);
    }
  });

  it('knows the ground', () => {
    expect(groundUnder({ x: 30, z: 60 })).toBe('wood');
    expect(groundUnder({ x: 0, z: 50 })).toBe('sand');
    expect(groundUnder({ x: 24, z: 10 })).toBe('stone');
    expect(groundUnder({ x: 36, z: 12 })).toBe('grass');
  });

  it('knows what a rubber chicken says', () => {
    expect(soundOf('rubber-chicken')).toBe('squeak');
    expect(soundOf('iron-sword')).toBe('clang');
    expect(soundOf('wooden-sword')).toBe('bonk');
  });
});

describe('the music', () => {
  const at = (time: number, more: Partial<TownStatus> = {}, shot = { number: 1, kind: 'follow', subjects: [] as number[] }) => moodOf({ time, shot, status: { event: null, battle: null, brawls: [], ...more } as unknown as TownStatus });
  const event = { name: 'Fishing derby', command: '!fish', places: [], startsAt: 100 } as TownStatus['event'];

  it('makes way for a countdown, then plays the event its own tune', () => {
    expect(at(50)).toEqual({ kind: 'town' });
    expect(at(80, { event })).toEqual({ kind: 'town' });
    expect(at(95, { event })).toEqual({ kind: 'hush' });
    expect(at(101, { event })).toEqual({ kind: 'hush' });
    expect(at(110, { event })).toEqual({ kind: 'event', tune: 'derby', part: 'whole' });
  });

  it('holds its breath for the last two in the arena', () => {
    const battle = (phase: string, left: number) => at(120, { event: { ...event!, command: '!arena' }, battle: { phase, left } as TownStatus['battle'] });
    expect(battle('drop', 16)).toMatchObject({ part: 'waiting' });
    expect(battle('fight', 16)).toMatchObject({ tune: 'arena', part: 'whole' });
    expect(battle('fight', 2)).toMatchObject({ part: 'last-two' });
    expect(battle('won', 1)).toEqual({ kind: 'hush' });
  });

  it('turns to a street fight only while the camera is on it', () => {
    const fight = (phase: string) => ({ brawls: [{ ids: [3, 8], phase }] }) as unknown as Partial<TownStatus>;
    const there = { number: 1, kind: 'brawl-wide', subjects: [3, 8] };
    expect(at(50, fight('face-off'), there)).toEqual({ kind: 'event', tune: 'brawl', part: 'waiting' });
    expect(at(50, fight('fight'), there)).toEqual({ kind: 'event', tune: 'brawl', part: 'whole' });
    expect(at(50, fight('over'), there)).toEqual({ kind: 'hush' });
    expect(at(50, fight('fight'))).toEqual({ kind: 'town' });
    // An event's countdown matters more.
    expect(at(95, { ...fight('fight'), event }, there)).toEqual({ kind: 'hush' });
  });
});

it('survives whatever was saved as the volumes', () => {
  expect(parseMix(null)).toEqual(DEFAULT_MIX);
  expect(parseMix('nonsense')).toEqual(DEFAULT_MIX);
  expect(parseMix('null')).toEqual(DEFAULT_MIX);
  expect(parseMix('{"music":250,"town":"loud","all":-3}')).toEqual({ ...DEFAULT_MIX, music: 100, all: 0 });
});
