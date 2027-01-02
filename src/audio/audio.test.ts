import { describe, expect, it } from 'vitest';
import type { Scene } from '../engine';
import type { TownStatus } from '../engine/feed';
import { sheet } from '../engine/sim/atlas';
import { makeRng } from '../engine/sim/rng';
import { CLIPS } from '../models/people/clips';
import type { Clip } from '../shared';
import { parseNotes } from './band/theory';
import { TIPTOE } from './band/tunes';
import { LOOPS, makeLoop, makeOneShot, ONE_SHOTS, type LoopName, type OneShot } from './effects/library';
import { babble, grunt, number, shout, sneeze, sob, timber, voiceOf } from './effects/voices';
import { moodOf, type Jukebox } from './jukebox';
import { ChairsMusic } from './chairs';
import { StatuesSounds } from './statues';
import type { Desk } from './desk';
import { FairSounds } from './fair';
import { HideMusic } from './hide';
import { IceSounds } from './ice';
import { PullSounds } from './pull';
import { DEFAULT_MIX, parseMix } from './mix';
import { ScrapyardSounds } from './scrapyard';
import { CUES, groundUnder, soundOf, type TownSounds } from './town';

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
    sound(number(voiceOf(7), r));
    sound(sneeze(voiceOf(7), r));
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
    const WALLOP = sheet('wallop');
    expect(groundUnder({ x: 30, z: 60 })).toBe('wood');
    expect(groundUnder({ x: 0, z: 50 })).toBe('sand');
    // On the course at Wallop Bay, and on the beach in front of it.
    expect(groundUnder(WALLOP.at(-186, 0.3, 80))).toBe('wood');
    expect(groundUnder(WALLOP.at(-186, 8.3, 172))).toBe('wood');
    expect(groundUnder(WALLOP.at(-186, -0.3, 48))).toBe('sand');
    expect(groundUnder({ x: 24, z: -30 })).toBe('stone');
    expect(groundUnder({ x: 64, z: -6 })).toBe('grass');
    expect(groundUnder({ x: -100, z: 14 })).toBe('dirt');
    expect(groundUnder(sheet('crown').at(250, 46, -230), 'ice')).toBe('iceStep');
    expect(groundUnder(sheet('gramophone').at(292, 15, -38), 'chairs')).toBe('wood');
  });

  it('knows what a rubber chicken says', () => {
    expect(soundOf('rubber-chicken')).toBe('squeak');
    expect(soundOf('iron-sword')).toBe('clang');
    expect(soundOf('wooden-sword')).toBe('bonk');
  });
});

it('hears the scrapyard dog breathe, stir and bark in time with its animation', () => {
  const heard: [string, number][] = [];
  let time = 100, growling = 0;
  const yard = new ScrapyardSounds({ at: (_: unknown, name: string) => heard.push([name, time]), loop: (_: string, level: number) => { growling = level; }, heard: () => ({ level: 1 }) } as unknown as TownSounds);
  const run = (mood: string, seconds: number, clatter: object | null = null) => {
    const dog = { mood, since: time, until: time + seconds, target: 1, clatter };
    for (let i = 0; i < Math.round(seconds * 60); i++, time += 1 / 60) yard.update({ time, eye: { x: -100, y: 2, z: 14 }, status: { dog } } as unknown as Scene);
    return heard.splice(0).map(([name]) => name);
  };
  expect(run('asleep', 12.6)).toEqual(['dogSnore', 'dogSnore', 'dogSnore']);
  expect(run('stirring', 1.7, { at: time, x: -100, z: 14 })).toEqual(['dogGrunt', 'tin']);
  expect(run('awake', 5)).toEqual([]);
  expect(growling).toBeGreaterThan(0);
  expect(run('barking', 3.2).filter((name) => name === 'dogBark')).toHaveLength(4);
  expect(growling).toBe(0);
});

it('tiptoes to notes that plucked strings have', () => {
  for (const note of TIPTOE.filter((n) => n !== '-')) {
    const [{ pitch }] = parseNotes(note, null);
    expect(pitch, note).toBeGreaterThanOrEqual(40);
    expect(pitch, note).toBeLessThanOrEqual(80);
  }
});

it('stops the record in musical chairs at the very moment, and lets it stick in between', () => {
  const done: string[] = [];
  let time = 200;
  const note = (what: string, wait = 0) => done.push(`${what} ${(time + wait).toFixed(2)}`);
  const jukebox = { layOn: () => note('lay on'), putAway: () => note('put away'), needleDown: (wound: boolean) => note(wound ? 'faster' : 'play'), needleUp: (wait: number) => note('stop', wait), needleSticks: (from: number, until: number) => { note('stick', from); note('go on', until); } };
  const chairs = new ChairsMusic(jukebox as unknown as Jukebox, { loop: () => {}, announce: () => {}, at: () => {} } as unknown as TownSounds);
  const run = (part: string, seconds: number, facts: object | null, stage = 'playing') => {
    const partAt = time;
    for (const end = time + seconds; time < end - 1e-6; time += 0.05) chairs.update({ time, status: { game: { id: 'chairs', stage, part, partAt, facts: facts && { chairs: 3, people: 4, ...facts } } } } as unknown as Scene);
    return done.splice(0);
  };
  expect(run('', 2, null, 'gathering')).toEqual(['lay on 200.00']);
  expect(run('music', 6, { stopsAt: 208, hiccup: [204.5, 205.2], final: false })).toEqual(['play 202.00', 'stick 204.50', 'go on 205.20', 'stop 208.00']);
  expect(run('scramble', 3, { stopsAt: 208, hiccup: [204.5, 205.2], final: false })).toEqual([]);
  expect(run('music', 5, { stopsAt: 216, hiccup: null, final: true })).toEqual(['faster 211.00', 'stop 216.00']);
  expect(run('scramble', 1, null, 'won')).toEqual(['put away 216.00']);
});

it('stops the music the moment the scarecrow looks round, and lets it run in the last dash', () => {
  const done: string[] = [];
  let time = 200;
  const note = (what: string, wait = 0) => done.push(`${what} ${(time + wait).toFixed(1)}`);
  const jukebox = { layOn: () => note('lay on'), putAway: () => note('put away'), needleDown: (wound: boolean) => note(wound ? 'faster' : 'play'), needleUp: (wait: number) => note('stop', wait) };
  const statues = new StatuesSounds(jukebox as unknown as Jukebox, { announce: (name: string, _: number, wait: number) => note(name, wait), at: () => {} } as unknown as TownSounds);
  const run = (part: string, seconds: number, facts: object | null, stage = 'playing') => {
    const partAt = time;
    for (const end = time + seconds; time < end - 1e-6; time += 0.05) statues.update({ time, people: [], status: { game: { id: 'statues', stage, part, partAt, facts: facts && { turns: [], toGo: 40, close: null, crow: null, caught: null, winner: null, wonAt: null, ...facts } } } } as unknown as Scene);
    return done.splice(0);
  };
  const look = { stopsAt: 206, turns: [[206, 0], [207, 1], [210, 1], [211, 0]] };
  expect(run('', 2, null, 'gathering')).toEqual(['lay on 200.0']);
  expect(run('creep', 4, look)).toEqual(['play 202.0', 'stop 206.0', 'neck 206.0']);
  expect(run('look', 5, look)).toEqual(['neck 210.0']);
  expect(run('dash', 3, { stopsAt: null, toGo: 8 })).toEqual(['faster 211.0']);
  expect(run('dash', 1, { stopsAt: null }, 'won')).toEqual(['put away 214.0']);
});

it('breaks each floe once, in time, and not too many of them', () => {
  const heard: [string, number][] = [];
  let time = 300;
  const note = (name: string, wait = 0) => heard.push([name, Number((time + wait).toFixed(1))]);
  const ice = new IceSounds({ duck: () => {} } as unknown as Desk, { announce: (name: string, _: number, wait: number) => note(name, wait), at: (_: unknown, name: string, _p: unknown, _l: number, _r: number, wait: number) => note(name, wait) } as unknown as TownSounds);
  const run = (seconds: number, facts: object) => {
    const all = { seed: 5, players: 20, breaks: [], cracksAt: 300.2, shelfGoesAt: 1e9, closesAt: 1e9, bolt: null, ...facts };
    for (const end = time + seconds; time < end - 1e-6; time += 1 / 30) ice.update({ time, eye: { x: 0, y: 5, z: 60 }, status: { game: { id: 'ice', facts: all } } } as unknown as Scene);
    return heard.splice(0);
  };
  expect(run(2, {})).toEqual([['bolt', 300.2]]);
  expect(run(2, { breaks: [[4, 303.5]] })).toEqual([['iceCreak', 302.4], ['iceBreak', 303.5]]);
  expect(run(3, { breaks: [[4, 303.5]], bolt: { at: 305, x0: 0, z0: 0, x1: 1, z1: 1 } })).toEqual([['bolt', 305]]);
  expect(run(1, { breaks: Array.from({ length: 20 }, (_, i) => [i, 308]) }).filter(([name]) => name === 'iceBreak').length).toBeLessThan(7);
});

it('screams when a full train goes over the top, and not when it is empty', () => {
  const run = (riders: number) => {
    const heard: string[] = [], loops: Record<string, number> = {};
    const fair = new FairSounds({ at: (_: unknown, name: string) => heard.push(name), loop: (name: string, level: number) => { loops[name] = Math.max(loops[name] ?? 0, level); }, heard: () => ({ level: 1, pan: 0 }), rested: () => false } as unknown as TownSounds);
    const people = Array.from({ length: riders }, (_, seat) => ({ seat: { ride: 'coaster', seat } }));
    for (let time = 610; time < 670; time += 1 / 30) fair.update({ time, people, eye: { x: 280, y: 4, z: 100 } } as unknown as Scene);
    return { heard, loops };
  };
  expect(run(24).heard.filter((name) => name === 'screams')).toHaveLength(3);
  const { heard, loops } = run(0);
  expect(heard.filter((name) => name.startsWith('scream'))).toEqual([]);
  expect(heard.filter((name) => name === 'airBrakes')).toHaveLength(2);
  for (const name of ['liftChain', 'coasterRush', 'carouselOrgan']) expect(loops[name], name).toBeGreaterThan(0.1);
});

it('sighs with whoever is found on camera, but not for everybody', () => {
  let sighs = 0;
  const hide = new HideMusic({ duck: () => {} } as unknown as Desk, { sting: () => ++sighs } as unknown as Jukebox);
  const at = (time: number, marks: object[], subjects: number[]) => hide.update({ time, shot: { subjects }, status: { game: { id: 'hide', left: 9, facts: { marks } } } } as unknown as Scene);
  at(400, [{ id: 3, kind: 'found', at: 399.9 }], [8]);
  expect(sighs).toBe(0);
  at(410, [{ id: 4, kind: 'found', at: 409.9 }, { id: 3, kind: 'found', at: 399.9 }], [4, 8]);
  at(410.1, [{ id: 4, kind: 'found', at: 409.9 }], [4, 8]);
  at(412, [{ id: 5, kind: 'found', at: 411.9 }], [5]);
  expect(sighs).toBe(1);
});

describe('the music', () => {
  const at = (time: number, more: Partial<TownStatus> = {}, shot = { number: 1, kind: 'follow', subjects: [] as number[] }) => moodOf({ time, shot, status: { event: null, battle: null, brawls: [], sea: { fight: null }, ...more } as unknown as TownStatus });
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

  it('gives every game its own tune, and leaves musical chairs to its record player', () => {
    const game = (id: string, stage: string, left = 9) => at(110, { event: { ...event!, command: id === 'beast' ? '!defend' : `!${id}` }, game: { id, stage, left, entered: 12 } as TownStatus['game'] });
    for (const id of ['hide', 'beast', 'cheese', 'ice', 'pull']) expect(game(id, 'playing')).toEqual({ kind: 'event', tune: id, part: 'whole' });
    // Everything that is run shares one.
    for (const id of ['race', 'bulls', 'triathlon']) expect(game(id, 'playing')).toEqual({ kind: 'event', tune: 'cheese', part: 'whole' });
    expect(game('ice', 'playing', 2)).toEqual({ kind: 'event', tune: 'ice', part: 'last-two' });
    expect(game('chairs', 'playing')).toEqual({ kind: 'hush' });
    expect(game('statues', 'playing')).toEqual({ kind: 'hush' });
    expect(game('ice', 'won', 1)).toEqual({ kind: 'hush' });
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

  it('strikes up a shanty for a fight at sea, but only on board', () => {
    const fight = (phase: string) => ({ sea: { fight: { phase } } }) as unknown as Partial<TownStatus>;
    const there = { number: 1, kind: 'sea-wide', subjects: [] };
    expect(at(50, fight('sighted'), there)).toEqual({ kind: 'event', tune: 'sea', part: 'waiting' });
    expect(at(50, fight('fight'), there)).toEqual({ kind: 'event', tune: 'sea', part: 'whole' });
    expect(at(50, fight('over'), there)).toEqual({ kind: 'hush' });
    expect(at(50, fight('fight'))).toEqual({ kind: 'town' });
  });
});

it('lets both sides of the tug of war shout by turns, and counts them in', () => {
  const heard: [number, string, number][] = [], drums: number[] = [];
  let now = 0;
  const town = { at: (_: Scene, name: string, place: { x: number }) => { if (name === 'heave') heard.push([now, name, place.x]); }, announce: () => {} } as unknown as TownSounds;
  const sounds = new PullSounds({ drum: (d: string) => { if (d === 'blockHigh') drums.push(now); }, hurry: () => {} } as unknown as Jukebox, town);
  const facts = { most: 20, need: 3, sides: [20, 20], round: 1, wins: [0, 0], rope: { along: 0, speed: 0, at: 0 }, drag: null };
  for (let i = 0; i < 1000; i++) {
    now = i / 60;
    const pulling = now >= 3.6;
    sounds.update({ time: now, people: [], status: { game: { id: 'pull', stage: 'playing', part: pulling ? 'pull' : 'ready', partAt: pulling ? 3.6 : 0, facts } } } as unknown as Scene);
  }
  expect(drums).toHaveLength(3);
  expect(heard.length).toBeGreaterThan(12);
  for (let i = 1; i < heard.length; i++) {
    expect(heard[i][0] - heard[i - 1][0]).toBeCloseTo(0.8, 1);
    expect(heard[i][2]).not.toBe(heard[i - 1][2]);
  }
});

it('survives whatever was saved as the volumes', () => {
  expect(parseMix(null)).toEqual(DEFAULT_MIX);
  expect(parseMix('nonsense')).toEqual(DEFAULT_MIX);
  expect(parseMix('null')).toEqual(DEFAULT_MIX);
  expect(parseMix('{"music":250,"town":"loud","all":-3}')).toEqual({ ...DEFAULT_MIX, music: 100, all: 0 });
});
