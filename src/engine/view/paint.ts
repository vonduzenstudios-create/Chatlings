import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../../shared';
import { noise } from '../sim/bareLand';
import { MADE } from './groundColors';
import { TILE_WIDE } from './groundTile';
import type { Mainland } from './mainland';

/** For roads, floors, rails and beams: shapes in flat colours that are drawn like the ground, so snow, rain and leaves fall on them as well. */

const C = (hex: string) => new THREE.Color(hex);
/** How well snow stays on each kind of ground. Anything else in this file holds it like a pavement. */
const HOLDS: Record<string, number> = { grass: 1.35, sand: 1, '#73777d': 0.52, '#efe8d2': 0.45, '#978d7c': 1, '#63493a': 0.5, '#c5cace': 0.1, '#8f9499': 0, '#8b6f52': 0.6, '#b08d5f': 0.62, '#c4684a': 0.5, '#f1e6d2': 0.45 };
const MADE_OF: Record<string, number> = {
  '#73777d': MADE.asphalt, '#c4684a': MADE.asphalt, '#efe8d2': MADE.chalk, '#f1e6d2': MADE.chalk, '#fffaf0': MADE.chalk, '#2b3138': MADE.chalk,
  '#c9c1ae': MADE.slabs, '#e6d8b8': MADE.slabs, '#d9ccb0': MADE.slabs, '#cbb68a': MADE.slabs, '#d9c69c': MADE.slabs,
  '#cdb98f': MADE.flags, '#d6c59d': MADE.flags, '#3d8a8c': MADE.setts, '#f6efdb': MADE.setts, '#eadcb6': MADE.setts, '#e08a6a': MADE.setts,
  '#b08d5f': MADE.soil, '#978d7c': MADE.soil, '#cfa851': MADE.soil, '#c79d4a': MADE.soil, '#8b6f52': MADE.wood, '#63493a': MADE.wood, '#b98f5f': MADE.wood,
  '#e2bd7c': MADE.sand, '#d0a563': MADE.sand, '#cfa765': MADE.sand, '#d9c08e': MADE.sand, '#c4a873': MADE.sand, '#86bf62': MADE.lawn, '#75ad54': MADE.lawn,
  // The trails in the Wilds: see wildsGround.ts.
  '#d2b277': MADE.soil, '#a9c9dc': MADE.sand, '#a98a74': MADE.soil, '#c9b26c': MADE.soil, '#fbe3b0': MADE.sand, '#cdbff2': MADE.soil,
  '#c5cace': MADE.plain, '#8f9499': MADE.plain, '#b8463c': MADE.plain, '#fbf7ea': MADE.plain, '#f2bb3f': MADE.plain, '#9aa6ad': MADE.plain, '#d9a441': MADE.plain, '#2f8f93': MADE.plain, '#a8483c': MADE.plain, '#d8ebe6': MADE.plain,
};

/** Collects flat-coloured boxes and joins them into one mesh. */
export class Paint {
  private parts: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, hex: string) {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.deleteAttribute('uv');
    const c = C(hex);
    const n = flat.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const lie = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) lie[i * 2 + 1] = HOLDS[hex] ?? 0.85;
    flat.setAttribute('lie', new THREE.BufferAttribute(lie, 2));
    flat.setAttribute('made', new THREE.BufferAttribute(new Float32Array(n).fill(MADE_OF[hex] ?? MADE.stone), 1));
    this.parts.push(flat);
  }

  /** A box by its middle on the ground, its size, and the height of its top. */
  slab(x: number, z: number, w: number, d: number, top: number, hex: string, thickness = 0.3) {
    this.add(new THREE.BoxGeometry(w, thickness, d).translate(x, top - thickness / 2, z), hex);
  }

  /** A strip along a line, `width` wide. A ragged one looks trodden rather than built. */
  ribbon(points: readonly Vec3[], width: number | ((i: number) => number), top: number, hex: string, ragged = 0) {
    const corners: number[] = [];
    const edge = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, half = (typeof width === 'number' ? width : width(i)) / 2;
      const [l1, l2] = [half + ragged * noise(p.x * 9, p.z * 9), half + ragged * noise(p.z * 9 + 40, p.x * 9)];
      const nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l;
      return [p.x + nx * l1, p.y + top, p.z + nz * l1, p.x - nx * l2, p.y + top, p.z - nz * l2];
    });
    for (let i = 1; i < edge.length; i++) {
      const [a, b] = [edge[i - 1], edge[i]];
      const [al, ar, bl, br] = [a.slice(0, 3), a.slice(3), b.slice(0, 3), b.slice(3)];
      corners.push(...al, ...ar, ...bl, ...ar, ...br, ...bl);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    g.computeVertexNormals();
    this.add(g, hex);
  }

  /** Moves an outline along a line: a beam, a wall or a deck. The points of `outline` are metres to the left and up, once round against the clock when seen by somebody who walks along the line. */
  sweep(points: readonly Vec3[], outline: readonly (readonly [aside: number, up: number])[], hex: string) {
    const corners: number[] = [], rings = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l;
      return outline.map(([aside, up]) => [p.x + nx * aside, p.y + up, p.z + nz * aside]);
    });
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < outline.length; k++) {
      const n = (k + 1) % outline.length, [p, q, r, t] = [rings[i - 1][k], rings[i - 1][n], rings[i][k], rings[i][n]];
      corners.push(...p, ...q, ...r, ...r, ...q, ...t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    g.computeVertexNormals();
    this.add(g, hex);
  }

  /** An upright strip along a line, seen from both sides. `aside` moves it to the left. */
  fence(points: readonly Vec3[], aside: number, from: number, to: number, hex: string) {
    const corners: number[] = [];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = ((b.z - a.z) / l) * aside, nz = (-(b.x - a.x) / l) * aside;
      const [a0, a1, b0, b1] = [[a.x + nx, a.y + from, a.z + nz], [a.x + nx, a.y + to, a.z + nz], [b.x + nx, b.y + from, b.z + nz], [b.x + nx, b.y + to, b.z + nz]];
      if (aside > 0) corners.push(...a0, ...b0, ...a1, ...a1, ...b0, ...b1);
      else corners.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    g.computeVertexNormals();
    this.add(g, hex);
  }

  join() { return mergeGeometries(this.parts); }
}

/** Cuts a line into pieces of about this length, which belong to the tile of ground they lie on. */
const PIECE = 160;
export function pieces<P extends Vec3>(line: readonly P[]): P[][] {
  const out: P[][] = [[line[0]]];
  let long = 0;
  for (let i = 1; i < line.length; i++) {
    out[out.length - 1].push(line[i]);
    long += Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z);
    if (long > PIECE && i < line.length - 1) { out.push([line[i]]); long = 0; }
  }
  return out;
}

/** Lays strips on the mainland, sorted by the tile that they lie on. */
export function strips(land: Mainland, draw: (on: (at: { x: number; z: number }) => Paint) => void) {
  const paints = new Map<string, { paint: Paint; at: { x: number; z: number } }>();
  draw((at) => {
    const key = `${Math.floor(at.x / TILE_WIDE)} ${Math.floor(at.z / TILE_WIDE)}`;
    let there = paints.get(key);
    if (!there) paints.set(key, (there = { paint: new Paint(), at }));
    return there.paint;
  });
  for (const { paint, at } of paints.values()) land.lay(paint.join(), at);
}
