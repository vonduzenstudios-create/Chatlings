import * as THREE from 'three';
import type { GameStatus } from '../../games/game';
import { baseOf, inTheWay, isFree, PARK, TALL, TEAMS } from '../../games/paintball/field';
import type { PaintballFacts } from '../../games/paintball/paintball';
import { STRETCHES } from '../../sim/places/splatter';
import { clearView } from '../../sim/world';
import { everyone, latest, seesAll, Tracker, type Rig, type Surroundings } from '../rigs';
import { Level } from '../steady';
import type { GameCamera } from './index';

/**
 * How paintball is filmed. A flight in through the gate of the Paint Works, each team at its base, and then over people's shoulders at whoever they
 * are shooting at. From straight above now and then, because that is where the circle of teams can be seen best.
 */

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const factsOf = (g: GameStatus) => g.facts as PaintballFacts;
const place = PARK.name;
const people = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'player' : 'players'}`;
const words = ['', 'One', 'Two', 'Three', 'Four', 'Five'];

/** From above, turning slowly. `all` has the whole field in it; otherwise it is over some of those who are left, close enough to tell what they are up to. */
function drone(g: GameStatus, s: Surroundings, all: boolean): Rig {
  const { r } = factsOf(g), from = s.random() * Math.PI * 2, way = s.random() < 0.5 ? 1 : -1;
  const left = s.people.filter((p) => p.paint && p.paint.by === null && p.visible);
  const about = left[Math.floor(s.random() * left.length)] ?? { x: PARK.x, z: PARK.z };
  const middle = new THREE.Vector3(all ? PARK.x : about.x, 0, all ? PARK.z : about.z);
  let reach = all ? r : 15;
  const find = (k: number) => {
    let n = 0, x = 0, z = 0;
    for (const p of left) if (p.paint?.by === null && (all || Math.hypot(p.x - middle.x, p.z - middle.z) < 20)) { n++; x += p.x; z += p.z; }
    if (!n) return;
    middle.x += (x / n - middle.x) * k;
    middle.z += (z / n - middle.z) * k;
    if (!all) return;
    // As the numbers go down, whoever is left matters more than the field.
    let far = 0;
    for (const p of left) if (p.paint?.by === null) far = Math.max(far, Math.hypot(p.x - middle.x, p.z - middle.z));
    reach += (Math.max(13, Math.min(r, far)) - reach) * k;
  };
  find(1);
  return {
    move(t, dt, out) {
      find(softly(dt, 1.8));
      const a = from + way * t * 0.05, d = reach * (all ? 0.75 : 1.15) + 4, up = reach * (all ? 0.95 : 0.68) + 4;
      out.eye.set(middle.x + Math.sin(a) * d, up, middle.z + Math.cos(a) * d);
      out.at.set(middle.x, 0.5, middle.z);
      out.fov = 50;
    },
  };
}

/** The whole field from the south, low enough to have the paint falls and the chimneys behind it. */
function beforeTheFalls(g: GameStatus, s: Surroundings): Rig {
  const { r } = factsOf(g), way = s.random() < 0.5 ? 1 : -1;
  return {
    move(t, _dt, out) {
      const a = way * (0.26 - t * 0.035), d = Math.min(54, r * 1.15 + 8);
      out.eye.set(PARK.x + Math.sin(a) * d, 9 + r * 0.24, PARK.z + Math.cos(a) * d);
      out.at.set(PARK.x, 5.5 - r * 0.02, PARK.z - 26);
      out.fov = 56;
    },
  };
}

/** Over the heads of the supporters on the walkway, those of a team that is still in it, and over the net. */
function fromTheWalkway(g: GameStatus, s: Surroundings): Rig {
  const { teams, r } = factsOf(g), still = teams.flatMap((left, i) => (left ? [i] : [])), team = still[Math.floor(s.random() * still.length)] ?? 0;
  // The first of these has no roof over it, and neither have the stretches on both sides of the next. No supporters stand at the gate or at the falls.
  const each = STRETCHES / TEAMS.length, stretch = team * each + (team === 2 ? 1 : 6), a = ((stretch + 0.5) / STRETCHES) * Math.PI * 2, way = s.random() < 0.5 ? 1 : -1;
  return {
    move(t, _dt, out) {
      const at = a + way * (t - 3.5) * 0.004;
      out.eye.set(PARK.x + Math.sin(at) * 69.3, 9.3, PARK.z + Math.cos(at) * 69.3);
      out.at.set(PARK.x + Math.sin(at) * r * 0.36, 1, PARK.z + Math.cos(at) * r * 0.36);
      out.fov = 55 - t * 0.35;
    },
  };
}

/** Is there somebody else right in front of the lens? */
const isTaken = (s: Surroundings, eye: { x: number; z: number }, but: number, room = 1.7) => s.people.some((p) => p.visible && p.id !== but && Math.hypot(p.x - eye.x, p.z - eye.z) < room);

/** Over somebody's shoulder, with the one they are aiming at in front of them. */
function overShoulder(s: Surroundings, id: number, foe: number, side: number): Rig | null {
  const me = s.people[id], them = s.people[foe];
  const at = (k: number) => {
    const dx = them.x - me.x, dz = them.z - me.z, d = Math.hypot(dx, dz) || 1, x = dx / d, z = dz / d;
    return { x: me.x - x * 4.8 + z * k * 1.6, y: 2.6, z: me.z - z * 4.8 - x * k * 1.6 };
  };
  const eye = [side, -side].map(at).find((e) => isFree(e.x, e.z, 0.35) && !inTheWay(e.x, e.z, them.x, them.z, TALL) && !isTaken(s, e, id));
  if (!eye) return null;
  const place = new THREE.Vector3(eye.x, eye.y, eye.z), one = new Tracker(s, [id], 0.55), other = new Tracker(s, [foe], 0.55);
  return {
    move(t, dt, out) {
      const a = one.update(dt), b = other.update(dt);
      out.eye.copy(place);
      out.eye.y += t * 0.03;
      // Mostly at the target, but never so that the one with the gun leaves the picture.
      out.at.lerpVectors(a, b, 0.55);
      out.fov = 47;
    },
  };
}

/** Low in front of somebody, looking up past the gun. */
function downTheBarrel(s: Surroundings, id: number, side: number): Rig | null {
  const p = s.people[id], track = new Tracker(s, [id], 0.55);
  for (const turn of [0.45, -0.45, 0.9, -0.9]) {
    const a = p.yaw + turn * side, eye = { x: p.x + Math.sin(a) * 5.4, y: 1.4, z: p.z + Math.cos(a) * 5.4 };
    if (!isFree(eye.x, eye.z, 0.35) || isTaken(s, eye, id) || !seesAll(s, eye, [id])) continue;
    return {
      move(t, dt, out) {
        out.eye.set(eye.x, eye.y + t * 0.05, eye.z);
        out.at.copy(track.update(dt));
        out.at.y -= 0.2;
        out.fov = 40 - t * 0.5;
      },
    };
  }
  return null;
}

/** Beside somebody who runs, from the side that is open and stays open for a bit. */
function alongside(s: Surroundings, id: number, either: number): Rig | null {
  const track = new Tracker(s, [id], 0.6), p = s.people[id], sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
  const side = [either, -either].find((k) => [0, 0.7, 1.4].every((t) => {
    const x = p.x + sin * p.speed * t, z = p.z + cos * p.speed * t, a = p.yaw + k * 0.75;
    return clearView(s.blockers, { x: x + Math.sin(a) * 8, y: 3.8, z: z + Math.cos(a) * 8 }, { x, y: 1.3, z });
  }));
  if (!side) return null;
  let yaw = p.yaw;
  return {
    move(t, dt, out) {
      yaw += Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)) * softly(dt, 1.2);
      const a = yaw + side * 0.75, at = track.update(dt), d = 8;
      out.eye.set(at.x + Math.sin(a) * d, 3.8 + t * 0.05, at.z + Math.cos(a) * d);
      out.at.copy(at);
      out.at.y -= 0.35;
      out.fov = 46;
    },
  };
}

/** Both of the last two in one picture, from the side that shows them best, or from higher up if neither does. */
function faceOff(s: Surroundings, ids: number[]): Rig {
  const track = new Tracker(s, ids, 0.7), eye = new THREE.Vector3(), [a, b] = ids.map((id) => s.people[id]), wide = new Level(Math.hypot(a.x - b.x, a.z - b.z), 1.4);
  // Side on to the two of them, but it doesn't swing round with every step that they take.
  let way = Math.atan2(b.x - a.x, b.z - a.z);
  const from = (side: number, steep: number, turn: number, m: { x: number; z: number }) => {
    const sin = Math.sin(way), cos = Math.cos(way), far = wide.at, d = Math.max(9, far * 1.05);
    return eye.set(m.x + (cos * side + sin * turn) * d, 3 + far * 0.2 + steep * d, m.z + (-sin * side + cos * turn) * d);
  };
  const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const [side, steep] = [[1, 0], [-1, 0], [1, 0.3], [-1, 0.3]].find(([k, up]) => seesAll(s, from(k, up, 0.2, middle), ids)) ?? [1, 0.6];
  return {
    move(t, dt, out) {
      const m = track.update(dt), now = Math.atan2(b.x - a.x, b.z - a.z);
      way += Math.atan2(Math.sin(now - way), Math.cos(now - way)) * softly(dt, 1.4);
      wide.to(Math.hypot(a.x - b.x, a.z - b.z), dt);
      out.eye.copy(from(side, steep, 0.25 - t * 0.02, m));
      out.at.copy(m);
      out.at.y = 1;
      out.fov = 48;
    },
  };
}

/** From above the bus road to the paint can, through the middle of the gate. */
const ENTRANCE = new THREE.CatmullRomCurve3(([[7, 19, 112], [2.5, 8.5, 82], [0, 4.7, 64], [0.3, 4.6, 52], [6, 8.5, 27]] as const).map(([x, y, z]) => new THREE.Vector3(PARK.x + x, y, PARK.z + z)), false, 'centripetal');

export const PAINTBALL_CAMERA: GameCamera = {
  meets: { eye: { x: PARK.x + 7, y: 8.5, z: PARK.z + 25 }, at: { x: PARK.x, y: 1.6, z: PARK.z }, place },

  opening: ({ part }) => (part === 'fight' ? null : part),

  part(part, g, s) {
    const facts = factsOf(g), since = s.time() - g.partAt;
    if (part === 'land') return {
      place, caption: () => 'Everybody gathers round the paint can',
      title: (now) => ({ text: 'One hit and you are out', note: `${people(now.entered)}, drawn into teams` }),
      rig: {
        // Down over the road, in below the arch with the falls straight ahead, and up to the crowd.
        move(t, _dt, out) {
          const now = t + since, k = ease(now / 7.5);
          ENTRANCE.getPointAt(k, out.eye);
          const a = Math.max(0, now - 7) * 0.03;
          out.eye.x += Math.sin(a) * 25;
          out.at.set(PARK.x, mix(13, 2.2, ease((now - 3.5) / 4)), PARK.z - mix(50, 1, ease((now - 3) / 4.5)));
          out.fov = mix(58, 50, k);
        },
      },
    };
    if (part === 'teams') return {
      place, caption: (now) => `${words[factsOf(now).teams.length]} teams, shared out evenly`,
      title: (now) => { const { teams } = factsOf(now); return { text: `${words[teams.length]} teams of ${teams[0].toLocaleString('en')}`, note: TEAMS.slice(0, teams.length).map((t) => t.name).join(', ') }; },
      rig: {
        move(t, _dt, out) {
          const a = 0.35 + t * 0.09, d = 20 + facts.r * 0.08;
          out.eye.set(PARK.x + Math.sin(a) * d, 10.5 + t * 0.5, PARK.z + Math.cos(a) * d);
          out.at.set(PARK.x, 1, PARK.z);
          out.fov = 50;
        },
      },
    };
    if (part === 'spread') return {
      place, caption: () => 'Off to the bases, in a circle round the field',
      rig: {
        // Straight up, so that all the teams can be seen to stream apart.
        move(t, _dt, out) {
          const k = ease((t + since) / 6);
          out.eye.set(PARK.x + mix(9, 2, k), mix(15, facts.r * 1.75 + 14, k), PARK.z + mix(20, facts.r * 0.62 + 4, k));
          out.at.set(PARK.x, 0, PARK.z + 1);
          out.fov = 52;
        },
      },
    };
    // Close to one of the bases, at the height of their eyes.
    const team = Math.floor(s.random() * facts.teams.length), b = baseOf(team, facts.teams.length, facts.r), out = new THREE.Vector3(b.x - PARK.x, 0, b.z - PARK.z).normalize();
    return {
      place, caption: () => `The ${TEAMS[team].name} team is ready`,
      title: () => ({ text: `${Math.min(3, Math.max(1, Math.ceil((facts.goAt ?? 0) - s.time())))}`, note: 'The last team standing wins' }),
      rig: {
        move(t, _dt, pose) {
          const k = ease(t / 3.6), d = mix(8.5, 6.5, k), aside = mix(4.5, 2.5, k);
          pose.eye.set(b.x - out.x * d + out.z * aside, mix(3.4, 2.3, k), b.z - out.z * d - out.x * aside);
          pose.at.set(b.x, 1.15, b.z);
          pose.fov = 48;
        },
      },
    };
  },

  wide(g, s) {
    // From the walkway, a small field in the middle would be too far away.
    const luck = s.random();
    return {
      rig: luck < 0.24 ? beforeTheFalls(g, s) : luck < 0.4 && factsOf(g).r > 40 ? fromTheWalkway(g, s) : drone(g, s, luck < 0.6), seconds: 6 + s.random() * 2, place, tagRange: 45,
      caption: (now) => {
        const { teams } = factsOf(now), still = teams.flatMap((left, i) => (left ? [`${TEAMS[i].name} ${left}`] : []));
        return still.length > 1 ? `Still in it: ${still.join(', ')}` : `The ${TEAMS[teams.findIndex((n) => n > 0)]?.name} team wins`;
      },
    };
  },

  // The one who is left of a team, and those who are after them. From high enough to see over whatever they hide behind.
  climax(c, g, s) {
    const rig = everyone(s, () => latest(g, s).climax?.ids ?? [], { lowest: 0.62 });
    return rig && {
      place, rig, caption: (now) => {
        const out = rig.shows().find((id) => s.people[id].pose !== 'stand' && !now.climax?.ids.includes(id));
        return now.spots.find((o) => o.kind === 'showdown' || (o.kind === 'last' && o.subjects[0] === (now.climax ?? c).ids[0]))?.caption ?? (out === undefined ? 'It is down to this' : `${s.people[out].name} is out, and that decides it`);
      },
    };
  },

  spot(spot, _g, s) {
    const [id, foe] = spot.subjects, side = s.random() < 0.5 ? -1 : 1;
    switch (spot.kind) {
      case 'showdown': return faceOff(s, spot.subjects);
      case 'duel': return (foe !== undefined && s.random() < 0.72 ? overShoulder(s, id, foe, side) : null) ?? downTheBarrel(s, id, side);
      case 'dash': return alongside(s, id, side);
      // The town's own shots know how to find somebody among all these things to hide behind.
      default: return null;
    }
  },
};
