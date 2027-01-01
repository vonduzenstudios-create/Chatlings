import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import { LET_GO, type CheeseFacts } from '../../games/cheese/cheeseRoll';
import { wheelAt } from '../../games/cheese/wheel';
import type { GameStatus } from '../../games/game';
import { byHill, HILL, hillAt, onHill, SNAP, SPANS, TRAP } from '../../sim/cheeseHill';
import { sheet } from '../../sim/atlas';
import { aboveGround, latest, type Rig, type Surroundings } from '../rigs';
import { frameAll } from '../framing';
import { Dolly, Level, overHeads } from '../steady';
import type { GameCamera } from './index';
import { inLine, keepUp, type Way } from './line';

/**
 * How the cheese roll is filmed. All of Cheese Mountain first, then up the run and through its arches to the crowd in the castle
 * gate, and face to face with the cheese. When it is won, the mousetrap goes off.
 *
 * The race itself is filmed the way the real one at Cooper's Hill is: wide, with the cheese in front and everybody tumbling after it
 * in one picture. From the bottom of the hill with a long lens, from the top over their backs, from the side, from a drone that backs
 * away down the hill, and from the finish. Every one of these zooms so that the cheese and the field fit (`Field`). Falls and faces
 * are for the small camera.
 *
 * The run is open up to 13 m from its middle. Beyond that stand lamps, the legs of the arches, and the stands.
 */

const at = (s: number, u: number, up: number): Vec3 => { const p = onHill(s, u); return { x: p.x, y: p.y + up, z: p.z }; };
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const factsOf = (g: GameStatus) => g.facts as CheeseFacts;

const WAY: Way = {
  at, half: 9,
  find: (p) => { const h = hillAt(p.x, p.z); return h ? { s: h.s, u: h.u, up: Math.max(0, p.y - h.y) } : null; },
  // The camera stops just past the line, so that they come over it.
  eye: (s, up, subject) => ({ s: Math.min(s, Math.max(HILL.finish + 9, subject + 4)), up }),
};
const follow = (s: Surroundings, id: number, seconds: number) => keepUp(WAY, s, id, seconds);
/** Where the first of them is now. */
const firstOf = (g: GameStatus, s: Surroundings) => () => Math.min(HILL.finish, factsOf(latest(g, s)).lead);
/** And how far to the side. */
const firstAcross = (g: GameStatus, s: Surroundings) => () => { const [id] = factsOf(latest(g, s)).front, p = s.people[id]; return (p && hillAt(p.x, p.z)?.u) ?? 0; };

/** People run next to each other across the whole hill, so it takes more room than a street does to see those in front. */
const ACROSS = { far: 9.5, up: 3.6, fov: 57, room: 8.5, long: 5, behind: 0.5, back: { far: 11.5, up: 5 } };
const HEADS = { within: 3.4, from: 1, most: 6 };
/** Alongside somebody, from the open side of the hill, with the mountain behind them. */
function beside(s: Surroundings, id: number, away: number, up: number, fov: number): Rig {
  const track = follow(s, id, 0.6), rise = overHeads(s.people, HEADS);
  return {
    move(t, dt, out) {
      // Never out among the lamps and the legs of the arches: rather further ahead of them then.
      const p = track(dt), u = Math.max(0.2 - HILL.half, p.u - away), ahead = 2.6 + t * 0.15 + away - (p.u - u);
      set(out.eye, at(p.s + ahead, u, 0));
      out.eye.y = Math.max(out.eye.y, at(p.s, p.u, 0).y) + up;
      rise(out.eye, t < 0.05 ? 0 : dt);
      set(out.at, at(p.s + 0.3, p.u, 0.8 + p.up * 0.7));
      out.fov = fov;
    },
  };
}

/** Backs away down the hill in front of the loose cheese, with everybody it is after in between. */
function fromTheCheese(g: GameStatus, s: Surroundings, side: number): Rig {
  const { legs } = factsOf(g), first = wheelAt(legs, s.time());
  const on = new Dolly(first.s, 0.7), over = new Level(first.u), air = new Level(0), lead = new Dolly(firstOf(g, s)(), 1, 60);
  return {
    move(t, dt, out) {
      const w = wheelAt(legs, s.time());
      const down = on.to(w.s, dt), across = over.to(w.u, dt), first = lead.to(firstOf(g, s)(), dt);
      // Ahead of the first runner as well, unless they have left the cheese far behind.
      const more = 10 * ease((first + 7 - down - 13) / 10) * ease((45 - first + down) / 12);
      const eye = Math.min(HILL.end - 3, down + mix(16, 13, ease(t / 5)) + more);
      // Through the middle of the gate and under its sign, not through a tower.
      const gate = ease((eye - (HILL.finish - 24)) / 16);
      set(out.eye, at(eye, mix(across * 0.7 + side * 2, side * 1.5, gate), mix(5.2 + more * 0.25, 2.5, gate)));
      aboveGround(out.eye, 1);
      set(out.at, at(down + 2.5, across * 0.7, 1 + air.to(w.air, dt) * 0.5));
      out.fov = 60;
    },
  };
}

/** Backs away in front of the leaders, out under the banner of the finish, and waits below it. The gate is round the picture when the first runs through. */
function atTheLine(s: Surroundings, ids: number[]): Rig {
  const place = () => Math.max(...ids.map((id) => { const p = s.people[id]; return hillAt(p.x, p.z)?.s ?? 0; }));
  const way = new Dolly(place(), 0.8);
  return {
    move(t, dt, out) {
      const lead = way.to(place(), dt), near = Math.min(HILL.finish - 3, lead);
      const eye = Math.min(HILL.finish + 12.5, lead + 16);
      set(out.eye, at(eye, -3.2 + t * 0.12, 2.8));
      set(out.at, at(near, -0.4, 1.9));
      out.fov = mix(50, 46, Math.min(1, (HILL.finish - 3 - near) / 20));
    },
  };
}

/** The cheese and everybody after it, as the wide shots frame them. All of it moves evenly, however much they stumble. */
class Field {
  front: number; back: number; wheel: number;
  private ways: [Dolly, Dolly, Dolly];
  private side: Level;

  constructor(private g: GameStatus, private s: Surroundings) {
    const { lead, back, wheel } = this.now();
    [this.front, this.back, this.wheel] = [lead, back, wheel.s];
    this.ways = [new Dolly(lead, 1, 60), new Dolly(back, 1.6, 60), new Dolly(wheel.s, 0.7, 60)];
    this.side = new Level(wheel.u, 0.8);
  }

  private now() {
    const { lead, pack, legs } = factsOf(latest(this.g, this.s)), wheel = wheelAt(legs, this.s.time());
    return { lead: Math.min(HILL.finish + 4, lead), back: Math.max(pack, lead - LONGEST), wheel };
  }

  /** Call this once for every picture. Gives back the points that belong in it. */
  move(dt: number): Vec3[] {
    const { lead, back, wheel } = this.now(), { ways: [a, b, c] } = this;
    [this.front, this.back, this.wheel] = [a.to(lead, dt), b.to(back, dt), c.to(wheel.s, dt)];
    const u = this.side.to(wheel.u, dt), points = [at(this.wheel, u, 3), at(this.wheel, u, 0)];
    for (const k of [-1, 1]) points.push(at(this.front + 1, k * HALF, 1.8), at(this.back, k * HALF, 1.8), at(this.back, k * HALF, 0));
    return points;
  }

  /** The middle of it all. */
  get middle() { return (Math.max(this.front, this.wheel) + this.back) / 2; }
}
/** Nobody further behind the first than this has to be in the picture, and this far to either side of the middle is enough. */
const LONGEST = 48, HALF = 7;

/** From the foot of the hill with a long lens, as everybody films it who has come to Cooper's Hill. It stands still, and only turns and zooms. */
function fromBelow(g: GameStatus, s: Surroundings): Rig {
  // Just above the upper arch at first, or that hides the gate.
  const field = new Field(g, s), eye = field.front < 20 ? SPANS[0].s - 6 : Math.min(HILL.end - 4, field.front + 74), side = s.random() < 0.5 ? -4.5 : 3.5;
  return {
    move(t, dt, out) {
      set(out.eye, at(eye, side, 9.5 + t * 0.12));
      frameAll(out, field.move(dt), { least: 27, most: 62 });
    },
  };
}

/** From the edge at the top, over the backs of everybody who throws themselves down there, with the valley below. */
function fromTheTop(g: GameStatus, s: Surroundings): Rig {
  const field = new Field(g, s);
  return {
    move(t, dt, out) {
      // In front of the gate, or its sign is in the way.
      set(out.eye, at(3.5 + t * 0.4, -5 + t * 0.3, 13 + t * 0.15));
      frameAll(out, field.move(dt), { least: 40, most: 60 });
    },
  };
}

/** Along a cable on the open side, a little above the race: the cheese on one side of the picture, the field behind it, and the mountain as the wall. */
function fromTheSide(g: GameStatus, s: Surroundings): Rig {
  // Up there the express runs along the run, so the camera stays on this side of it. Further down it is far overhead.
  const field = new Field(g, s), away = field.front > 60 ? 42 : 25.5;
  return {
    move(t, dt, out) {
      const points = field.move(dt), mid = field.middle, p = byHill(mid + 4, t * 0.2 - away);
      out.eye.set(p.x, onHill(mid, 0).y + (away > 30 ? 14.5 : 10.5), p.z);
      aboveGround(out.eye, 3);
      frameAll(out, points, { least: 40, most: 66 });
    },
  };
}

/** A drone that backs away down the hill in front of everybody, low enough to go through the arches. */
function drone(g: GameStatus, s: Surroundings): Rig {
  const field = new Field(g, s), side = s.random() < 0.5 ? -1 : 1, away = new Dolly(0, 1.5, 60);
  let first = true;
  return {
    move(t, dt, out) {
      const points = field.move(dt), goal = Math.max(field.front + 24, field.wheel + 13);
      if (first) away.at = goal;
      first = false;
      set(out.eye, at(Math.min(HILL.end - 4, away.to(goal, dt)), side * (5 - t * 0.35), 10.5));
      frameAll(out, points, { least: 42, most: 64 });
    },
  };
}

/** The same from behind: after the whole field, with the cheese getting away at the far end of it. */
function after(g: GameStatus, s: Surroundings): Rig {
  const field = new Field(g, s), side = s.random() < 0.5 ? -1 : 1;
  return {
    move(t, dt, out) {
      const points = field.move(dt);
      set(out.eye, at(Math.max(-12, field.back - 13), side * (4 - t * 0.3), 7.5));
      frameAll(out, points, { least: 42, most: 62 });
    },
  };
}

/** From high up in front of the mousetrap, with a stand on either side, and the cheese and everybody after it coming down in the middle. */
function bowl(g: GameStatus, s: Surroundings): Rig {
  const field = new Field(g, s);
  return {
    move(t, dt, out) {
      set(out.eye, at(HILL.end - 4.5, -7 + t * 0.6, 12.5 - t * 0.2));
      frameAll(out, field.move(dt), { least: 31, most: 62 });
    },
  };
}

/** The end of it, from the corner of the field, where the sign of the gate hides nobody: whoever can still win comes down at the line, in one picture with the gate and what they are after. */
export function finish(g: GameStatus, s: Surroundings): Rig {
  const field = new Field(g, s);
  return {
    move(t, dt, out) {
      const [cheese, foot] = field.move(dt), points = [cheese, foot];
      for (const k of [-1, 1]) points.push(at(field.front + 1, k * 5, 1.8), at(field.front - 13, k * 5, 2.2), at(HILL.finish, k * HILL.gate, 0));
      set(out.eye, at(HILL.end - 7, -14.5 + t * 0.2, 7.5));
      frameAll(out, points, { least: 34, most: 62, room: 1.1 });
    },
  };
}

/** Who is in front, and how far they still have to go. */
const leads = (s: Surroundings) => (now: GameStatus) => {
  const { front: [first], lead, wonAt } = factsOf(now), { name } = s.people[first], left = Math.round(HILL.finish - lead);
  return wonAt !== null ? `${name} is first over the line` : left > 1 ? `${name} is in front, with ${left} metres to go` : `${name} is nearly there`;
};

type WideShot = 'below' | 'top' | 'side' | 'drone' | 'after' | 'bowl' | 'finish';
export const WIDE: Record<WideShot, (g: GameStatus, s: Surroundings) => Rig> = { below: fromBelow, top: fromTheTop, side: fromTheSide, drone, after, bowl, finish };
/**
 * Which of them may come next, by how far down the first is, and how likely. The arches, the gate and the ledges decide that:
 * each of them hides the race from some places for a while.
 */
export const NEXT: [until: number, chances: Partial<Record<WideShot, number>>][] = [
  [20, { side: 1 }],
  [34, { top: 3, side: 2 }],
  [50, { below: 3, top: 1, after: 1 }],
  [84, { drone: 3, after: 2 }],
  [98, { side: 3, drone: 2, after: 1 }],
  [110, { drone: 2, after: 1 }],
  [148, { bowl: 2, drone: 1 }],
  [Infinity, { finish: 1 }],
];
let lastWide: WideShot | null = null;

/** The trap part of the show: from so long after the win, for so long. */
const TRAP_SHOT = { from: 0.75, until: SNAP.after + 2.3 };

const players = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'runner' : 'runners'}`;

/** The mountain's own sheet. */
const M = sheet('cheese');
/** Where the countdown ends. */
const CALLED = at(15, -4, 5.5);

export const cheeseCamera: GameCamera = {
  meets: { eye: CALLED, at: at(-3, 0, 1.5), place: HILL.name },

  invites: (seconds) => ({
    // Along the mountain, far enough out for all of it: the bowl with the trap, the arches, the fall, and the castle.
    move(t, _dt, out) {
      const k = ease((t / seconds) * 0.8 + 0.1);
      out.eye.set(M.x(mix(-218, -146, k)), mix(64, 60, k), M.z(-104));
      out.at.set(M.x(mix(-112, -76, k)), mix(25, 38, k), M.z(-224));
      out.fov = 52;
    },
  }),

  arrives: (seconds) => {
    // Up over the terraces, round the front of the castle, and down to its gate, where the cheese is waiting.
    const eye = new THREE.CatmullRomCurve3([M.at(-66, 44, -148), M.at(-46, 62, -178), M.at(-26, 76, -214), CALLED].map((p) => new THREE.Vector3(p.x, p.y, p.z)), false, 'centripetal');
    return {
      move(t, _dt, out) {
        const k = ease(t / seconds);
        eye.getPoint(k, out.eye);
        out.at.set(M.x(mix(8, 23, k)), mix(78, 74.5, k), M.z(mix(-250, -255, k)));
        out.fov = mix(52, 50, k);
      },
    };
  },

  // From below, with the finish, the arches and the castle behind them.
  winner: (id, s) => {
    const track = follow(s, id, 0.6), rise = overHeads(s.people, { ...HEADS, most: 2.4 });
    return {
      move(t, dt, out) {
        const p = track(dt);
        set(out.eye, at(p.s + 5.4, mix(p.u * 0.6 + 2.2, p.u * 0.6 + 0.6, ease(t / 9)), 1 + p.up * 0.35));
        aboveGround(out.eye, 0.6);
        rise(out.eye, t < 0.05 ? 0 : dt);
        set(out.at, at(p.s, p.u + 0.1, 1.75 + p.up));
        out.fov = mix(52, 46, ease(t / 9));
      },
    };
  },

  opening(g, time) {
    const { wonAt } = factsOf(g);
    if (wonAt !== null) return time > wonAt + TRAP_SHOT.from && time < wonAt + TRAP_SHOT.until ? 'trap' : null;
    return g.part === 'race' ? null : g.part;
  },

  part(part, g, s) {
    const { letGo } = factsOf(g), since = s.time() - g.partAt;
    if (part === 'land') return {
      place: HILL.name, caption: () => 'Everybody is up at the castle',
      title: (now) => ({ text: 'First to the bottom wins', note: `${players(now.entered)}, one cheese` }),
      rig: {
        // Up the run from above the finish, through both arches, to everybody in the castle gate.
        move(t, _dt, out) {
          const k = ease((t + since) / (LET_GO - 3.8));
          const eye = mix(HILL.finish - 9, 22, k);
          set(out.eye, at(eye, mix(-2, -5, k), 6 + 3 * Math.sin(k * Math.PI)));
          set(out.at, at(eye - mix(44, 26, k), 0, mix(5, 6.5, k)));
          out.fov = 56;
        },
      },
    };
    if (part === 'ready') return {
      place: HILL.name, caption: () => 'The cheese is ready to go',
      title: () => ({ text: `${Math.min(3, Math.max(1, Math.ceil(letGo - s.time())))}`, note: 'Catch the cheese' }),
      rig: {
        move(t, _dt, out) {
          const k = ease(t / 4);
          set(out.eye, at(mix(9, 6.8, k), mix(3.4, 1.8, k), mix(1.5, 1.1, k)));
          set(out.at, at(0, 0, 1.5));
          out.fov = mix(50, 46, k);
        },
      },
    };
    if (part === 'trap') {
      const { wonAt, front } = factsOf(g), bang = wonAt! + SNAP.after + SNAP.down;
      return {
        place: HILL.name, subjects: front.slice(0, 1), caption: (now) => `${s.people[factsOf(now).front[0]].name} is first over the line`,
        rig: {
          // Out of the way of those who are still coming in, and shaken by the bang.
          move(t, _dt, out) {
            const after = s.time() - bang, shake = after > 0 ? 0.32 * Math.exp(-after * 5) : 0;
            set(out.eye, at(HILL.finish + 3.6 + t * 0.35, 9.2, 3.1 + shake * Math.sin(after * 55)));
            set(out.at, at(HILL.end - 4, -1.2, TRAP.hinge * 0.62));
            out.fov = 62;
          },
        },
      };
    }
    const from = fromBelow(g, s);
    lastWide = 'below';
    return {
      place: HILL.name, caption: () => 'After that cheese!', title: () => (s.time() < letGo + 1.4 ? { text: 'Go, cheese, go!', note: 'It gets a head start' } : { text: 'After it!', note: 'First to the bottom wins' }),
      // The cheese comes over the edge, and then everybody else.
      rig: from,
    };
  },

  // Everybody and the cheese in one picture, from beginning to end.
  holds: true,

  wide(g, s, news) {
    const { lead } = factsOf(g), chances = Object.entries(NEXT.find(([until]) => lead < until)![1]) as [WideShot, number][];
    const open = chances.length > 1 ? chances.filter(([id]) => id !== lastWide) : chances;
    let luck = s.random() * open.reduce((sum, [, n]) => sum + n, 0);
    // The cheese comes after them: that has to be seen from in front.
    const id = (lastWide = news?.kind === 'chased' ? 'drone' : news?.kind === 'sprint' ? 'finish' : (open.find(([, n]) => (luck -= n) < 0) ?? open[0])[0]);
    return {
      rig: WIDE[id](g, s), seconds: 8 + s.random() * 1.5, place: HILL.name, tagRange: 60,
      caption: leads(s),
    };
  },

  climax: (_c, g, s) => ({ place: HILL.name, rig: finish(g, s), caption: leads(s) }),

  spot(spot, g, s) {
    const [id] = spot.subjects, side = s.random() < 0.6 ? -1 : 1;
    // From the side nobody but them is in the picture, so that is for whoever leads.
    const alone = factsOf(g).front[0] === id;
    switch (spot.kind) {
      case 'chased': return fromTheCheese(g, s, side);
      case 'sprint': return atTheLine(s, spot.subjects);
      case 'line': return {
        move(t, _dt, out) {
          set(out.eye, at(HILL.finish + 10 - t * 0.4, -5.5, 2.6));
          set(out.at, at(HILL.finish, 0.5, 1));
          out.fov = 50;
        },
      };
      case 'hit': case 'tumble': return alone && s.random() < 0.5 ? beside(s, id, 9.5, 2.6, 48) : inLine(WAY, s, id, { ...ACROSS, side: side * 2.4, front: firstOf(g, s), across: firstAcross(g, s) });
      case 'slide': return alone && s.random() < 0.5 ? beside(s, id, 8.5, 2, 48) : inLine(WAY, s, id, { ...ACROSS, side: side * 2, look: 0.5, front: firstOf(g, s), across: firstAcross(g, s) });
      default: return !alone || s.random() < 0.5 ? inLine(WAY, s, id, { ...ACROSS, side: side * 2.6, look: 2, front: firstOf(g, s), across: firstAcross(g, s) }) : beside(s, id, 9, 2.6, 48);
    }
  },
};
