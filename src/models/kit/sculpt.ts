import * as THREE from 'three';
import { Glow, type Paint, type PaintSpec } from './paint';

export type V3 = readonly [number, number, number];
export type V2 = readonly [number, number];

/** Level of detail: 0 is a close-up, 1 is street view, 2 is seen from across the city. */
export type Lod = 0 | 1 | 2;

/** Motion that the shader adds to parts of world models. */
export const Motion = {
  none: 0,
  /** Turns around the model's X axis as the instance travels. Wheels. */
  roll: 1,
  /** Turns steadily around the Z axis. Windmill sails. */
  spinZ: 2,
  /** Turns steadily around the Y axis. Lighthouse lamp, weather vane. */
  spinY: 3,
  /** Leans in the wind, more the higher it is. Trees and grass. */
  sway: 4,
  /** Ripples away from the pivot. Flags and banners. */
  flag: 5,
  /** Rises and falls. Boats and floats. */
  bob: 6,
  /** Beats around an upright hinge. Wings. */
  flap: 7,
  /** Part of a face that grows and shrinks around its own pivot. Brows and mouths. */
  own: 8,
  /** Part of an eye that stays as it is when the eyes close. */
  eye: 9,
  /** An upper eyelid. How far this point goes down to close it, as an angle over LID_TURN, is added to this number. */
  lid: 10,
  /** The wings of something that flies: they lie still on the ground and beat in the air. The pivot is where a wing begins. */
  soar: 12,
} as const;
export const LID_TURN = 4;

/** The height of a clump of leaves is kept in steps of this many to a metre. */
export const SHED_STEPS = 25;

interface Common {
  /** Darkens (or lightens) from the bottom of this piece to its top. */
  shade?: V2;
}
export interface BoxOpts extends Common {
  bevel?: number;
  /** Scale of the top face compared to the bottom. */
  taper?: number | V2;
  /** Slides the top face along x and z. */
  lean?: V2;
  /** Treat y as the centre instead of the bottom. */
  centre?: boolean;
  // The rest only shows on Fine, see fine/fine.ts.
  /** Pushes the points about by this much, in metres, so that nothing is quite straight. */
  worn?: number;
  /** Cuts large faces into squares of this size, so that they can take shade and dents. */
  cells?: number;
  /** How round the edges are: 1 or 2 steps. */
  round?: 1 | 2;
  /** Leaves out the bottom, when nobody will ever see it. */
  open?: boolean;
}
export interface RoundOpts extends Common {
  seg?: number;
  bevel?: number;
  smooth?: boolean;
  open?: boolean;
  /** Squash along z. */
  flat?: number;
}

export type SkinFn = (x: number, y: number, z: number) => readonly [number, number, number];

const tmpV = new THREE.Vector3();
const tmpN = new THREE.Vector3();
const colour = new THREE.Color();

/**
 * Builds a model out of simple rounded shapes and turns it into one geometry.
 *
 * Shapes take their detail from `lod`, and `fine()` / `mid()` skip small parts from afar, so a
 * single function describes a model at every distance.
 */
export class Sculpt {
  protected pos: number[] = [];
  protected nor: number[] = [];
  protected col: number[] = [];
  protected mat: number[] = [];
  protected bones: number[] = [];
  protected anim: number[] = [];
  protected localY: number[] = [];
  protected idx: number[] = [];
  protected hasAnim = false;

  protected m = new THREE.Matrix4();
  protected nm = new THREE.Matrix3();
  protected mirrored = false;
  protected skinFn: SkinFn | null = null;
  protected motion: [number, number, number, number] = [0, 0, 0, 0];
  private windowSeed = 0;
  private sameWindow = false;
  private shed = 0;

  constructor(readonly lod: Lod = 0, readonly skinned = false) {}

  /** True for close-ups only. Use for small details. */
  get fine() {
    return this.lod === 0;
  }
  /** True for close-ups and street view. */
  get mid() {
    return this.lod <= 1;
  }
  /** Round segments for this distance. */
  seg(n: number) {
    return this.lod === 0 ? n : this.lod === 1 ? Math.max(5, Math.round(n * 0.55)) : Math.max(4, Math.round(n * 0.34));
  }

  /** Everything made in `fn` has this surface, one of TILE in fine/tiles.ts. Only Fine can show it. */
  of(_tile: number, fn: () => void) {
    fn();
    return this;
  }

  /** What `fn` makes lights up together with the window that was made last. */
  behindGlass(fn: () => void) {
    this.sameWindow = true;
    fn();
    this.sameWindow = false;
    return this;
  }

  // ---- placement -------------------------------------------------------------------------

  /** Runs `fn` moved to (x, y, z), then turned (radians) and scaled. */
  at(x: number, y: number, z: number, fn: () => void, o: { rx?: number; ry?: number; rz?: number; s?: number | V3 } = {}) {
    const saved = this.m.clone();
    const s = o.s ?? 1;
    const scale = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ'));
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, scale));
    this.nm.getNormalMatrix(this.m);
    fn();
    this.m.copy(saved);
    this.nm.getNormalMatrix(this.m);
    return this;
  }

  /** Runs `fn` twice, the second time mirrored to the other side (x becomes -x). */
  both(fn: (side: 1 | -1) => void) {
    fn(1);
    const was = this.mirrored;
    this.mirrored = !was;
    this.at(0, 0, 0, () => fn(-1), { s: [-1, 1, 1] });
    this.mirrored = was;
    return this;
  }

  /** Attaches everything made in `fn` to a bone, or to two bones by position. */
  bone(b: number | SkinFn, fn: () => void) {
    const saved = this.skinFn;
    this.skinFn = typeof b === 'number' ? () => [b, b, 0] : b;
    fn();
    this.skinFn = saved;
    return this;
  }

  /** Gives everything made in `fn` a motion around a pivot (in the current placement). */
  moving(kind: number, pivot: V3, fn: () => void) {
    const saved = this.motion;
    tmpV.set(...pivot).applyMatrix4(this.m);
    this.motion = [kind, tmpV.x, tmpV.y, tmpV.z];
    this.hasAnim = true;
    fn();
    this.motion = saved;
    return this;
  }

  /** Leaves made in `fn` can shrink away to nothing around `centre`, for trees in winter. Use inside `moving` with sway. */
  shedding(centre: V3, fn: () => void) {
    const [motion, shed] = [this.motion, this.shed];
    tmpV.set(...centre).applyMatrix4(this.m);
    // Sway only needs the height of its pivot, so the other two numbers are free for this.
    this.motion = [Motion.sway, tmpV.x, motion[2], tmpV.z];
    this.shed = Math.min(255, Math.max(1, 1 + Math.round(tmpV.y * SHED_STEPS)));
    fn();
    [this.motion, this.shed] = [motion, shed];
    return this;
  }

  // ---- raw vertices ----------------------------------------------------------------------

  protected vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, p: PaintSpec, rand: number) {
    tmpV.set(x, y, z).applyMatrix4(this.m);
    tmpN.set(nx, ny, nz).applyMatrix3(this.nm).normalize();
    this.pos.push(tmpV.x, tmpV.y, tmpV.z);
    this.nor.push(tmpN.x, tmpN.y, tmpN.z);
    colour.setHex(p.c, THREE.SRGBColorSpace);
    this.col.push(colour.r, colour.g, colour.b, p.shine ?? 0);
    this.mat.push(p.slot ?? 0, p.glow ?? 0, rand, this.shed);
    this.localY.push(y);
    if (this.skinned) {
      const w = this.skinFn ? this.skinFn(tmpV.x, tmpV.y, tmpV.z) : ([0, 0, 0] as const);
      this.bones.push(w[0], w[1], Math.round(w[2] * 255), 0);
    }
    this.anim.push(...this.motion);
    return this.pos.length / 3 - 1;
  }

  /** Adds a triangle and turns it to face the way its normals point. */
  protected tri(a: number, b: number, c: number) {
    if (a === b || b === c || a === c) return;
    const p = this.pos;
    const n = this.nor;
    const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az;
    const vx = p[c * 3] - ax, vy = p[c * 3 + 1] - ay, vz = p[c * 3 + 2] - az;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-16) return;
    const d =
      cx * (n[a * 3] + n[b * 3] + n[c * 3]) +
      cy * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) +
      cz * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2]);
    if (d >= 0) this.idx.push(a, b, c);
    else this.idx.push(a, c, b);
  }
  protected quadIdx(a: number, b: number, c: number, d: number) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  protected piece(paint: Paint, o: Common | undefined, fn: (p: PaintSpec, rand: number) => void) {
    const start = this.localY.length;
    const spec = typeof paint === 'number' ? { c: paint } : paint;
    // Each window gets its own number, which decides when its light goes on.
    if (spec.glow === Glow.window && !this.sameWindow) this.windowSeed = (this.windowSeed * 97 + 61) % 256;
    const rand = spec.glow === Glow.window ? this.windowSeed : 0;
    fn(spec, rand);
    if (o?.shade) {
      let lo = Infinity, hi = -Infinity;
      for (let i = start; i < this.localY.length; i++) {
        lo = Math.min(lo, this.localY[i]);
        hi = Math.max(hi, this.localY[i]);
      }
      for (let i = start; i < this.localY.length; i++) {
        const t = hi > lo ? (this.localY[i] - lo) / (hi - lo) : 0;
        const k = o.shade[0] + (o.shade[1] - o.shade[0]) * t;
        for (let c = 0; c < 3; c++) this.col[i * 4 + c] = Math.min(1, this.col[i * 4 + c] * k);
      }
    }
    return this;
  }

  // ---- shapes ----------------------------------------------------------------------------

  /** Box with softened edges. x and z are its centre, y its bottom. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint, o: BoxOpts = {}) {
    return this.piece(paint, o, (p, rand) => {
      const hx = w / 2, hy = h / 2, hz = d / 2;
      const cy = o.centre ? y : y + hy;
      const [tx, tz] = typeof o.taper === 'number' ? [o.taper, o.taper] : (o.taper ?? [1, 1]);
      const [lx, lz] = o.lean ?? [0, 0];
      const auto = Math.min(w, h, d) * 0.14;
      const r = this.lod === 2 ? 0 : Math.min(o.bevel ?? Math.min(auto, 0.08), Math.min(hx, hy, hz) * 0.98);
      const put = (px: number, py: number, pz: number, nx: number, ny: number, nz: number) => {
        const t = (py + hy) / h;
        const kx = 1 + (tx - 1) * t, kz = 1 + (tz - 1) * t;
        return this.vert(x + px * kx + lx * t, cy + py, z + pz * kz + lz * t, nx, ny, nz, p, rand);
      };
      // Three vertices per corner, one for each face that meets there.
      const id: number[][] = [];
      for (let i = 0; i < 8; i++) {
        const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, sz = i & 4 ? 1 : -1;
        const slopeX = (w * (1 - tx)) / 2 / h, slopeZ = (d * (1 - tz)) / 2 / h;
        id.push([
          put(sx * hx, sy * (hy - r), sz * (hz - r), sx, slopeX, 0),
          put(sx * (hx - r), sy * hy, sz * (hz - r), 0, sy, 0),
          put(sx * (hx - r), sy * (hy - r), sz * hz, 0, slopeZ, sz),
        ]);
      }
      const bits = [1, 2, 4];
      for (let a = 0; a < 3; a++) {
        const u = bits[(a + 1) % 3], v = bits[(a + 2) % 3];
        for (const s of [0, bits[a]]) this.quadIdx(id[s][a], id[s | u][a], id[s | u | v][a], id[s | v][a]);
        if (r > 0) {
          // Bevel strips along the edges that run in direction a.
          const b = (a + 1) % 3, c = (a + 2) % 3;
          for (const e of [0, u, v, u | v]) {
            const i = id[e], j = id[e | bits[a]]!;
            this.quadIdx(i[b], j[b], j[c], i[c]);
          }
        }
      }
      if (r > 0) for (const c of id) this.tri(c[0], c[1], c[2]);
    });
  }

  /** A profile of [radius, height] points turned around the Y axis. */
  lathe(x: number, y: number, z: number, profile: readonly V2[], paint: Paint, o: RoundOpts & { arc?: number; from?: number } = {}) {
    return this.piece(paint, o, (p, rand) => {
      const seg = this.seg(o.seg ?? 14);
      const arc = o.arc ?? Math.PI * 2;
      const from = o.from ?? 0;
      const flat = o.flat ?? 1;
      const n = profile.length;
      const segN: V2[] = [];
      for (let i = 0; i < n - 1; i++) {
        const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1];
        const l = Math.hypot(dr, dy) || 1;
        segN.push([dy / l, -dr / l]);
      }
      const ring = (r: number, h: number, nr: number, ny: number) => {
        const ids: number[] = [];
        for (let s = 0; s <= seg; s++) {
          const a = from + (s / seg) * arc;
          const sn = Math.sin(a), cs = Math.cos(a);
          ids.push(this.vert(x + r * sn, y + h, z + r * cs * flat, nr * sn, ny, (nr * cs) / flat, p, rand));
        }
        return ids;
      };
      let prev: number[] | null = null;
      for (let i = 0; i < n; i++) {
        const [r, h] = profile[i];
        const a = segN[i - 1], b = segN[i];
        const soft = a && b && (o.smooth || a[0] * b[0] + a[1] * b[1] > 0.62);
        const join = (q: number[]) => {
          if (prev) for (let s = 0; s < seg; s++) this.quadIdx(prev[s], prev[s + 1], q[s + 1], q[s]);
        };
        if (soft) {
          const nr = a[0] + b[0], ny = a[1] + b[1], l = Math.hypot(nr, ny) || 1;
          const q = ring(r, h, nr / l, ny / l);
          join(q);
          prev = q;
        } else {
          if (a) join(ring(r, h, a[0], a[1]));
          prev = b ? ring(r, h, b[0], b[1]) : null;
        }
      }
    });
  }

  /** Cylinder or cone with softened rims. y is its bottom. */
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, paint: Paint, o: RoundOpts = {}) {
    return this.piece(paint, o, (p, rand) => {
      const seg = this.seg(o.seg ?? 12);
      const flat = o.flat ?? 1;
      const b = this.lod === 2 ? 0 : Math.min(o.bevel ?? Math.min(Math.max(r0, r1) * 0.14, h * 0.2, 0.06), h * 0.49);
      const slope = (r0 - r1) / h;
      const b0 = Math.min(b, r0 * 0.9), b1 = Math.min(b, r1 * 0.9);
      const rings: [number, number, number, number][] = o.open
        ? [[r0, 0, 1, slope], [r1, h, 1, slope]]
        : [[0, 0, 0, -1], [r0 - b0, 0, 0, -1], [r0, b0, 1, slope], [r1, h - b1, 1, slope], [r1 - b1, h, 0, 1], [0, h, 0, 1]];
      let prev: number[] | null = null;
      for (const [r, ry, nr, ny] of rings) {
        const ids: number[] = [];
        for (let s = 0; s <= seg; s++) {
          const a = (s / seg) * Math.PI * 2;
          const sn = Math.sin(a), cs = Math.cos(a);
          ids.push(this.vert(x + r * sn, y + ry, z + r * cs * flat, nr * sn, ny, (nr * cs) / flat, p, rand));
        }
        if (prev) for (let s = 0; s < seg; s++) this.quadIdx(prev[s], prev[s + 1], ids[s + 1], ids[s]);
        prev = ids;
      }
    });
  }

  /** Ball. `pow` above 2 squares it off: 2 is round, 4 is a soft cube. */
  ball(x: number, y: number, z: number, r: number | V3, paint: Paint, o: Common & { seg?: number; pow?: number; from?: number; to?: number; bend?: (x: number, y: number, z: number) => V3 } = {}) {
    return this.piece(paint, o, (p, rand) => {
      const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
      const seg = this.seg(o.seg ?? 14);
      const rings = Math.max(3, Math.round(seg * 0.6));
      const pow = o.pow ?? 2;
      const from = o.from ?? 0, to = o.to ?? 1; // 0 is the top, 1 the bottom
      const grid: number[][] = [];
      for (let i = 0; i <= rings; i++) {
        const v = (from + (to - from) * (i / rings)) * Math.PI;
        const row: number[] = [];
        for (let s = 0; s <= seg; s++) {
          const a = (s / seg) * Math.PI * 2;
          const dx = Math.sin(v) * Math.sin(a), dy = Math.cos(v), dz = Math.sin(v) * Math.cos(a);
          const k = pow === 2 ? 1 : 1 / Math.pow(Math.abs(dx) ** pow + Math.abs(dy) ** pow + Math.abs(dz) ** pow, 1 / pow);
          let px = dx * k, py = dy * k, pz = dz * k;
          const nx = (Math.sign(px) * Math.abs(px) ** (pow - 1)) / rx;
          const ny = (Math.sign(py) * Math.abs(py) ** (pow - 1)) / ry;
          const nz = (Math.sign(pz) * Math.abs(pz) ** (pow - 1)) / rz;
          px *= rx; py *= ry; pz *= rz;
          if (o.bend) [px, py, pz] = o.bend(px, py, pz);
          row.push(this.vert(x + px, y + py, z + pz, nx, ny, nz, p, rand));
        }
        if (i) for (let s = 0; s < seg; s++) this.quadIdx(grid[i - 1][s], grid[i - 1][s + 1], row[s + 1], row[s]);
        grid.push(row);
      }
    });
  }

  /** Tube through points. Radius can change along the way. The 'top' cap is round at the start and flat at the end. */
  tube(points: readonly V3[], radius: number | readonly number[], paint: Paint, o: Common & { seg?: number; caps?: 'round' | 'flat' | 'none' | 'top'; flat?: number; smooth?: number; closed?: boolean } = {}) {
    return this.piece(paint, o, (p, rand) => {
      let pts = points.map((q) => new THREE.Vector3(...q));
      let rad = typeof radius === 'number' ? pts.map(() => radius) : [...radius];
      if (o.smooth) {
        const steps = Math.max(2, this.lod === 0 ? o.smooth : Math.ceil(o.smooth * (this.lod === 1 ? 0.5 : 0.3)));
        const curve = new THREE.CatmullRomCurve3(pts, o.closed, 'centripetal');
        const src = rad;
        const out: THREE.Vector3[] = [], outR: number[] = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          out.push(curve.getPoint(t));
          const f = t * (src.length - 1), k = Math.min(src.length - 2, Math.floor(f));
          outR.push(src[k] + (src[k + 1] - src[k]) * (f - k));
        }
        pts = out;
        rad = outR;
      } else if (o.closed) {
        pts.push(pts[0].clone());
        rad.push(rad[0]);
      }
      const seg = this.seg(o.seg ?? 8);
      const flat = o.flat ?? 1;
      const n = pts.length;
      const tan = pts.map((_, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        if (o.closed && (i === 0 || i === n - 1)) return pts[1].clone().sub(pts[n - 2]).normalize();
        return b.clone().sub(a).normalize();
      });
      const u = new THREE.Vector3(1, 0, 0);
      if (Math.abs(tan[0].x) > 0.9) u.set(0, 0, 1);
      u.addScaledVector(tan[0], -u.dot(tan[0])).normalize();
      const w = new THREE.Vector3();
      let prev: number[] | null = null;
      const ring = (c: THREE.Vector3, r: number, t: THREE.Vector3, lift: number) => {
        const ids: number[] = [];
        const cr = Math.sqrt(Math.max(0, 1 - lift * lift));
        for (let s = 0; s <= seg; s++) {
          const a = (s / seg) * Math.PI * 2;
          const cu = Math.cos(a), cw = Math.sin(a) * flat;
          ids.push(
            this.vert(
              c.x + (u.x * cu + w.x * cw) * r, c.y + (u.y * cu + w.y * cw) * r, c.z + (u.z * cu + w.z * cw) * r,
              (u.x * cu + (w.x * Math.sin(a)) / flat) * cr + t.x * lift,
              (u.y * cu + (w.y * Math.sin(a)) / flat) * cr + t.y * lift,
              (u.z * cu + (w.z * Math.sin(a)) / flat) * cr + t.z * lift,
              p, rand,
            ),
          );
        }
        if (prev) for (let s = 0; s < seg; s++) this.quadIdx(prev[s], prev[s + 1], ids[s + 1], ids[s]);
        prev = ids;
      };
      const caps = o.closed ? 'none' : (o.caps ?? 'round');
      const capSteps = this.lod === 0 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const t = tan[i];
        u.addScaledVector(t, -u.dot(t)).normalize();
        w.crossVectors(t, u);
        const c = pts[i], r = rad[i];
        if (i === 0 && (caps === 'round' || caps === 'top'))
          for (let k = capSteps; k > 0; k--) {
            const a = (k / capSteps) * (Math.PI / 2);
            ring(c.clone().addScaledVector(t, -Math.sin(a) * r * Math.min(1, flat * 1.2)), Math.cos(a) * r, t, -Math.sin(a));
          }
        if (i === 0 && caps === 'flat') {
          ring(c, 0, t, -1);
          ring(c, r, t, -1);
          prev = null;
        }
        ring(c, r, t, 0);
        if (i === n - 1 && caps === 'round')
          for (let k = 1; k <= capSteps; k++) {
            const a = (k / capSteps) * (Math.PI / 2);
            ring(c.clone().addScaledVector(t, Math.sin(a) * r * Math.min(1, flat * 1.2)), Math.cos(a) * r, t, Math.sin(a));
          }
        if (i === n - 1 && (caps === 'flat' || caps === 'top')) {
          prev = null;
          ring(c, r, t, 1);
          ring(c, 0, t, 1);
        }
      }
    });
  }

  /** A flat outline in x and y, given depth along z (centred) with softened edges. */
  slab(x: number, y: number, z: number, outline: readonly V2[], depth: number, paint: Paint, o: Common & { bevel?: number; smooth?: boolean } = {}) {
    return this.piece(paint, o, (p, rand) => {
      let pts = outline.map((q) => new THREE.Vector2(q[0], q[1]));
      if (THREE.ShapeUtils.area(pts) < 0) pts = pts.reverse();
      const n = pts.length;
      const b = this.lod === 2 ? 0 : Math.min(o.bevel ?? 0.03, depth * 0.45);
      const edgeN = pts.map((q, i) => {
        const r = pts[(i + 1) % n];
        return new THREE.Vector2(r.y - q.y, -(r.x - q.x)).normalize();
      });
      const inset = pts.map((q, i) => {
        const a = edgeN[(i + n - 1) % n], c = edgeN[i];
        const m = a.clone().add(c);
        const k = b / Math.max(0.35, 1 + a.dot(c));
        return new THREE.Vector2(q.x - m.x * k, q.y - m.y * k);
      });
      const faces = THREE.ShapeUtils.triangulateShape(pts, []);
      const hd = depth / 2;
      for (const s of [1, -1]) {
        const f = inset.map((q) => this.vert(x + q.x, y + q.y, z + s * hd, 0, 0, s, p, rand));
        for (const t of faces) this.tri(f[t[0]]!, f[t[1]]!, f[t[2]]!);
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const [n0, n1] = this.edgeNormals(edgeN, i, o.smooth);
          const e0 = this.vert(x + pts[i].x, y + pts[i].y, z + s * (hd - b), n0.x, n0.y, 0, p, rand);
          const e1 = this.vert(x + pts[j].x, y + pts[j].y, z + s * (hd - b), n1.x, n1.y, 0, p, rand);
          if (b > 0) this.quadIdx(f[i], f[j], e1, e0);
        }
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [n0, n1] = this.edgeNormals(edgeN, i, o.smooth);
        const v = (q: THREE.Vector2, s: number, m: THREE.Vector2) => this.vert(x + q.x, y + q.y, z + s * (hd - b), m.x, m.y, 0, p, rand);
        this.quadIdx(v(pts[i], 1, n0), v(pts[j], 1, n1), v(pts[j], -1, n1), v(pts[i], -1, n0));
      }
    });
  }
  private edgeNormals(edgeN: THREE.Vector2[], i: number, smooth?: boolean): [THREE.Vector2, THREE.Vector2] {
    const n = edgeN.length;
    const c = edgeN[i];
    if (!smooth) return [c, c];
    const soft = (q: THREE.Vector2) => (q.dot(c) > 0.5 ? q.clone().add(c).normalize() : c);
    return [soft(edgeN[(i + n - 1) % n]), soft(edgeN[(i + 1) % n])];
  }

  /** Lumpy ball for leaves, bushes, clouds and rocks. `facet` keeps the faces flat. */
  blob(x: number, y: number, z: number, r: number | V3, paint: Paint, o: Common & { lumps?: number; seed?: number; facet?: boolean; detail?: number } = {}) {
    return this.piece(paint, o, (p, rand) => {
      const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
      const detail = Math.max(0, (o.detail ?? 2) - this.lod);
      const ico = new THREE.IcosahedronGeometry(1, detail === 0 ? 0 : detail === 1 ? 1 : 3);
      const src = ico.getAttribute('position');
      const lumps = o.lumps ?? 0.12, sd = (o.seed ?? 0) * 12.9;
      const wob = (a: number, b: number, c: number) =>
        1 + lumps * (Math.sin(a * 3.1 + sd) * Math.cos(b * 2.7 - sd * 1.3) + 0.6 * Math.sin(c * 4.3 + a * 2.1 + sd * 0.7) + 0.4 * Math.cos(b * 5.2 + c * 3.3 + sd * 2.1));
      const at = (i: number): V3 => {
        const a = src.getX(i), b = src.getY(i), c = src.getZ(i), k = wob(a, b, c);
        return [a * k * rx, b * k * ry, c * k * rz];
      };
      if (o.facet) {
        for (let i = 0; i < src.count; i += 3) {
          const t = [at(i), at(i + 1), at(i + 2)] as const;
          const [A, B, D] = t;
          const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
          const n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
          const f = t.map((q) => this.vert(x + q[0], y + q[1], z + q[2], n[0], n[1], n[2], p, rand));
          this.tri(f[0], f[1], f[2]);
        }
      } else {
        const seen = new Map<string, number>();
        const ids: number[] = [];
        for (let i = 0; i < src.count; i++) {
          const key = `${src.getX(i).toFixed(3)},${src.getY(i).toFixed(3)},${src.getZ(i).toFixed(3)}`;
          let id = seen.get(key);
          if (id === undefined) {
            const q = at(i);
            id = this.vert(x + q[0], y + q[1], z + q[2], q[0] / (rx * rx), q[1] / (ry * ry), q[2] / (rz * rz), p, rand);
            seen.set(key, id);
          }
          ids.push(id);
        }
        for (let i = 0; i < ids.length; i += 3) this.tri(ids[i], ids[i + 1], ids[i + 2]);
      }
      ico.dispose();
    });
  }

  /** A single four-sided face seen from both sides. For cloth, petals and leaves. */
  sheet(a: V3, b: V3, c: V3, d: V3, paint: Paint, o: Common & { oneSided?: boolean } = {}) {
    return this.piece(paint, o, (p, rand) => {
      const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
      for (const s of o.oneSided ? [1] : [1, -1]) {
        const v = [a, b, c, d].map((q) => this.vert(q[0], q[1], q[2], n.x * s, n.y * s, n.z * s, p, rand));
        this.quadIdx(v[0], v[1], v[2], v[3]);
      }
    });
  }

  /**
   * Cloth made of a grid of points, seen from both sides. f(u, v) gives each point.
   * With `centre` it is a solid skin instead: one side only, facing away from that point.
   */
  cloth(nu: number, nv: number, f: (u: number, v: number) => V3, paint: Paint, o: Common & { back?: Paint; centre?: V3; closed?: boolean } = {}) {
    const U = this.lod === 0 ? nu : Math.max(1, Math.round(nu / (this.lod === 1 ? 2 : 4)));
    const V = this.lod === 0 ? nv : Math.max(1, Math.round(nv / (this.lod === 1 ? 2 : 4)));
    const P: THREE.Vector3[][] = [];
    for (let i = 0; i <= U; i++) P.push(Array.from({ length: V + 1 }, (_, j) => new THREE.Vector3(...f(i / U, j / V))));
    const N = P.map((row, i) =>
      row.map((_, j) => {
        // On a closed loop the first and last columns meet, so they share a direction.
        const seam = o.closed && (i === 0 || i === U);
        const du = P[seam ? 1 : Math.min(U, i + 1)][j].clone().sub(P[seam ? U - 1 : Math.max(0, i - 1)][j]);
        const dv = P[i][Math.min(V, j + 1)].clone().sub(P[i][Math.max(0, j - 1)]);
        const n = du.cross(dv);
        // Where the cloth gathers to a point, borrow the direction from the next row.
        if (n.lengthSq() < 1e-10) {
          const q = j > 0 ? j - 1 : j + 1;
          n.copy(P[Math.min(U, i + 1)][q]).sub(P[Math.max(0, i - 1)][q]).cross(P[i][Math.min(V, q + 1)].clone().sub(P[i][Math.max(0, q - 1)]));
        }
        n.normalize();
        if (o.centre && n.dot(P[i][j].clone().sub(new THREE.Vector3(...o.centre))) < 0) n.negate();
        return n;
      }),
    );
    for (const s of o.centre ? [1] : [1, -1])
      this.piece(s < 0 && o.back !== undefined ? o.back : paint, o, (p, rand) => {
        const ids = P.map((row, i) => row.map((q, j) => {
          const n = N[i][j];
          return this.vert(q.x, q.y, q.z, n.x * s, n.y * s, n.z * s, p, rand);
        }));
        for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) this.quadIdx(ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]);
      });
    return this;
  }

  // ---- finishing -------------------------------------------------------------------------

  /** Moves every vertex made so far. */
  warp(fn: (x: number, y: number, z: number) => V3 | null) {
    for (let i = 0; i < this.pos.length; i += 3) {
      const q = fn(this.pos[i], this.pos[i + 1], this.pos[i + 2]);
      if (q) [this.pos[i], this.pos[i + 1], this.pos[i + 2]] = q;
    }
    return this;
  }

  /** Darkens everything close to the ground, which seats a building on its plot. */
  grounded(height = 1.2, dark = 0.72) {
    for (let i = 0; i < this.pos.length / 3; i++) {
      const t = Math.min(1, Math.max(0, this.pos[i * 3 + 1] / height));
      const k = dark + (1 - dark) * t;
      for (let c = 0; c < 3; c++) this.col[i * 4 + c] *= k;
    }
    return this;
  }

  get triangles() {
    return this.idx.length / 3;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const n = this.pos.length / 3;
    const nor = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) nor[i * 4 + c] = Math.round(this.nor[i * 3 + c] * 127);
    const col = new Uint16Array(n * 4);
    for (let i = 0; i < col.length; i++) col[i] = Math.round(Math.min(1, this.col[i]) * 65535);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.mat), 4));
    if (this.skinned) g.setAttribute('aBone', new THREE.BufferAttribute(new Uint8Array(this.bones), 4));
    if (this.hasAnim) g.setAttribute('aAnim', new THREE.BufferAttribute(new Float32Array(this.anim), 4));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
