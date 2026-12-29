import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Shot } from '../arena/fighter';
import type { Person } from '../feed';
import { MAGIC, type Celebration } from './celebration';

/** Arrows, stones, spears and bolts of light, on their way from one fighter to another. */

const MOST = 400;
/** How long an arrow that missed stays in the ground, in seconds. */
const STICKS = 9;
/** The tomato fight and paintball draw what they throw and shoot themselves. */
type Missile = Exclude<Shot['missile'], 'tomato' | 'paint'>;
type Thrown = Shot & { missile: Missile };
/** How high each one rises on the way, as a share of the distance. */
const ARC: Record<Missile, number> = { arrow: 0.06, stone: 0.11, bolt: 0.015, spear: 0.1 };
const TRAIL: Record<Missile, { length: number; width: number; color: THREE.Color }> = {
  arrow: { length: 3.2, width: 0.05, color: new THREE.Color('#fff6dd').multiplyScalar(0.55) },
  stone: { length: 1.5, width: 0.07, color: new THREE.Color('#efe6d2').multiplyScalar(0.3) },
  bolt: { length: 2.6, width: 0.2, color: new THREE.Color('#a87bff') },
  spear: { length: 2.4, width: 0.07, color: new THREE.Color('#fff6dd').multiplyScalar(0.4) },
};

interface Flying { shot: Thrown; from: THREE.Vector3; to: THREE.Vector3; landed: boolean }

const isOurs = (shot: Shot): shot is Thrown => shot.missile !== 'tomato' && shot.missile !== 'paint';

export class Missiles {
  readonly object = new THREE.Group();
  private flying: Flying[] = [];
  /** When each person last let something go, as far as we know. */
  private known = new Map<number, number>();
  private shapes: Record<Missile, THREE.InstancedMesh>;
  private trails: THREE.InstancedMesh;

  constructor(private celebration: Celebration) {
    const solid = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true });
    const many = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(g, m, MOST);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.object.add(mesh);
      return mesh;
    };
    this.shapes = {
      arrow: many(arrow(), solid()), spear: many(spear(), solid()),
      stone: many(tint(new THREE.IcosahedronGeometry(0.11, 0), '#9a9384'), solid()),
      bolt: many(tint(new THREE.IcosahedronGeometry(0.19, 1), '#e6d6ff'), new THREE.MeshBasicMaterial({ vertexColors: true })),
    };
    const tail = new THREE.ConeGeometry(1, 1, 6, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.trails = many(tail, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55, side: THREE.DoubleSide }));
    this.trails.setColorAt(0, new THREE.Color());
  }

  update(time: number, people: readonly Person[]) {
    for (const p of people) {
      const { shot } = p;
      if (!shot || !isOurs(shot) || this.known.get(p.id) === shot.at || time < shot.at) continue;
      this.known.set(p.id, shot.at);
      if (time > shot.lands || !p.visible) continue;
      const from = new THREE.Vector3(p.x + Math.sin(p.yaw) * 0.6, p.y + 1.25, p.z + Math.cos(p.yaw) * 0.6);
      this.flying.push({ shot: shot as Thrown, from, to: new THREE.Vector3(shot.x, shot.y + 0.12, shot.z), landed: false });
    }
    this.object.visible = this.flying.length > 0;
    if (!this.object.visible) return;
    const counts: Record<Missile, number> = { arrow: 0, stone: 0, bolt: 0, spear: 0 };
    let trails = 0;
    this.flying = this.flying.filter((m) => {
      const { shot, from, to } = m;
      const { missile, hits } = shot;
      const target = hits === null ? null : people[hits];
      if (target && !m.landed) to.set(target.x, target.y + 1.1, target.z);
      const length = from.distanceTo(to);
      const along = (u: number, out: THREE.Vector3) => {
        out.lerpVectors(from, to, u);
        out.y += 4 * u * (1 - u) * length * ARC[missile];
        return out;
      };
      const u = Math.min(1, (time - shot.at) / (shot.lands - shot.at));
      if (u >= 1 && !m.landed) {
        m.landed = true;
        if (missile === 'bolt') this.celebration.burst(to, time, MAGIC[1], 0.2, MAGIC[0]);
        // Only what missed is left lying in the grass.
        if (hits !== null || missile === 'bolt') return false;
      }
      if (time > shot.lands + STICKS || time < shot.at - 1) return false;
      along(u, AT);
      along(Math.max(0, u - 0.02), BEFORE);
      if (u < 0.02) along(0.02, AHEAD).sub(BEFORE).add(AT);
      else AHEAD.copy(AT).multiplyScalar(2).sub(BEFORE);
      LOOK.lookAt(AHEAD, AT, UP);
      TURN.setFromRotationMatrix(LOOK);
      if (counts[missile] < MOST) {
        // It sinks away at the end rather than popping out of sight.
        const left = Math.min(1, Math.max(0.01, (shot.lands + STICKS - time) / 0.6));
        this.shapes[missile].setMatrixAt(counts[missile]++, M.compose(AT, TURN, SIZE.setScalar(left)));
      }
      if (u < 1 && trails < MOST) {
        const { length: long, width, color } = TRAIL[missile];
        this.trails.setMatrixAt(trails, M.compose(AT, TURN, SIZE.set(width, width, Math.min(long, u * length))));
        this.trails.setColorAt(trails++, color);
      }
      return true;
    });
    for (const [missile, mesh] of Object.entries(this.shapes) as [Missile, THREE.InstancedMesh][]) {
      mesh.count = counts[missile];
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.trails.count = trails;
    this.trails.instanceMatrix.needsUpdate = this.trails.instanceColor!.needsUpdate = true;
  }
}

const M = new THREE.Matrix4(), LOOK = new THREE.Matrix4(), TURN = new THREE.Quaternion();
const AT = new THREE.Vector3(), BEFORE = new THREE.Vector3(), AHEAD = new THREE.Vector3(), SIZE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

function tint(g: THREE.BufferGeometry, hex: string) {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex), n = flat.getAttribute('position').count, colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  return flat;
}

/** Both point along +z, with the tip where the missile is. A little larger than life, to be seen from across a field. */
const along = (g: THREE.BufferGeometry, z: number) => g.rotateX(Math.PI / 2).translate(0, 0, z);

function arrow() {
  const vane = (turn: number) => tint(new THREE.BoxGeometry(0.14, 0.008, 0.2).translate(0, 0, -0.92).rotateZ(turn), '#d9483b');
  return mergeGeometries([
    tint(along(new THREE.CylinderGeometry(0.014, 0.014, 0.95, 5), -0.55), '#c79a63'),
    tint(along(new THREE.ConeGeometry(0.036, 0.13, 5), -0.05), '#aeb8c4'),
    vane(0), vane(Math.PI / 2),
  ]);
}

function spear() {
  return mergeGeometries([
    tint(along(new THREE.CylinderGeometry(0.02, 0.018, 1.6, 6), -1.05), '#b98f5f'),
    tint(along(new THREE.ConeGeometry(0.055, 0.28, 4), -0.13), '#aeb8c4'),
    tint(along(new THREE.CylinderGeometry(0.028, 0.028, 0.09, 6), -0.33), '#c7503f'),
  ]);
}
