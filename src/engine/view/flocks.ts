import { ANIMALS } from '../../models/catalogue';
import type { AnimalClip, Animals, Vec3 } from '../../shared';
import { between, makeRng, pickWeighted } from '../sim/rng';
import { type Flock, flocksOf } from '../sim/places/flocks';
import type { World } from '../sim/world';
import { groundHeight } from './terrain';

/** The sheep and cows out in the country. They only live while a camera is near, and each stays in the circle of its flock. */

/** Seen from this many metres away. */
const SEEN = 420;
/** How close two of them come, for every metre of their height. */
const ROOM = 1.15;

interface Grazer { kind: Flock['kind']; handle: number; x: number; y: number; z: number; yaw: number; speed: number; clip: AnimalClip; goal: { x: number; z: number } | null; left: number }

export class Flocks {
  readonly all: Grazer[] = [];
  /** Those that a camera is near to. */
  near: Grazer[] = [];
  private readonly flocks: { flock: Flock; members: Grazer[]; awake: boolean }[];
  private readonly r = makeRng(77);

  constructor(private herd: Animals, { placements }: Pick<World, 'placements'>) {
    this.flocks = flocksOf(placements).map((flock, f) => {
      const members = Array.from({ length: flock.many }, (_, i): Grazer => {
        const a = (i / flock.many) * Math.PI * 2 + this.r(), d = flock.r * between(this.r, 0.35, 0.8), x = flock.x + Math.sin(a) * d, z = flock.z + Math.cos(a) * d;
        const g: Grazer = { kind: flock.kind, handle: herd.add(flock.kind, f * 3 + i), x, y: groundHeight(x, z) + 0.02, z, yaw: this.r() * 6, speed: 0, clip: 'eat', goal: null, left: this.r() * 6 };
        herd.setTransform(g.handle, g.x, g.y, g.z, g.yaw);
        herd.play(g.handle, 'eat', { fade: 0 });
        herd.setVisible(g.handle, false);
        this.all.push(g);
        return g;
      });
      return { flock, members, awake: false };
    });
  }

  update(dt: number, eyes: readonly Vec3[], night: number) {
    dt = Math.min(dt, 0.1);
    this.near = [];
    for (const f of this.flocks) {
      const awake = eyes.some((e) => Math.hypot(e.x - f.flock.x, e.z - f.flock.z) < SEEN);
      if (awake !== f.awake) { f.awake = awake; for (const g of f.members) this.herd.setVisible(g.handle, awake); }
      if (!awake) continue;
      for (const g of f.members) this.live(g, f.flock, f.members, dt, night > 0.6);
      this.near.push(...f.members);
    }
  }

  private live(g: Grazer, flock: Flock, members: readonly Grazer[], dt: number, dark: boolean) {
    const { r } = this;
    if (g.goal) {
      const dx = g.goal.x - g.x, dz = g.goal.z - g.z, d = Math.hypot(dx, dz), off = Math.atan2(Math.sin(Math.atan2(dx, dz) - g.yaw), Math.cos(Math.atan2(dx, dz) - g.yaw)), { walk } = ANIMALS[g.kind];
      g.yaw += Math.max(-1.6 * dt, Math.min(1.6 * dt, off));
      g.speed = walk * Math.max(0, 1 - Math.abs(off));
      const x = g.x + Math.sin(g.yaw) * g.speed * dt, z = g.z + Math.cos(g.yaw) * g.speed * dt, room = ANIMALS[g.kind].h * ROOM;
      // Whoever is in the way was there first.
      const blocked = members.some((o) => o !== g && Math.hypot(o.x - x, o.z - z) < Math.min(room, Math.hypot(o.x - g.x, o.z - g.z)));
      if (!blocked) { g.x = x; g.z = z; g.y += Math.max(-dt, Math.min(dt, groundHeight(x, z) + 0.02 - g.y)); }
      if (d < 0.3 || blocked || (g.left -= dt) < 0) { g.goal = null; g.left = 0; }
      else this.play(g, 'walk');
    } else {
      g.speed = 0;
      if ((g.left -= dt) <= 0) {
        const next = pickWeighted(r, dark ? ([['sleep', 5], ['eat', 1], ['walk', 0.4]] as const) : ([['eat', 6], ['walk', 3], ['idle', 2], ['play', 0.3]] as const));
        if (next === 'walk') { const a = r() * Math.PI * 2, d = flock.r * Math.sqrt(r()); g.goal = { x: flock.x + Math.sin(a) * d, z: flock.z + Math.cos(a) * d }; g.left = 20; }
        else { this.play(g, next); g.left = next === 'play' ? 2.5 : next === 'sleep' ? between(r, 15, 40) : between(r, 4, 12); }
      }
    }
    this.herd.setTransform(g.handle, g.x, g.y, g.z, g.yaw);
  }

  private play(g: Grazer, clip: AnimalClip) { g.clip = clip; this.herd.play(g.handle, clip, { fade: 0.4 }); }
}
