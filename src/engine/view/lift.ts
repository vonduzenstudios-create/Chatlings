import * as THREE from 'three';
import type { Field } from '../../shared';
import { ASIDE, HANGS, LINES, type CableLine, type LineId } from '../lift/line';

const LOOKS = { crown: { cabin: 'cable_cabin', cable: '#2b3440' }, cheese: { cabin: 'cheese_cabin', cable: '#4a3a2c' } } as const;

/** The cable cars: their cabins, and the cable that they hang from. It goes by the time alone, like the people in it. */
export class LiftView {
  readonly object = new THREE.Group();
  private lines = (Object.keys(LINES) as LineId[]).map((id) => ({ line: LINES[id], look: LOOKS[id] }));
  private cabins: number[][];

  constructor(private field: Field) {
    this.cabins = this.lines.map(({ line, look }) => Array.from({ length: line.cabins }, (_, i) => field.add(look.cabin, { ...line.cabinAt(i, 0), seed: i * 5 + 1 })));
    for (const { line, look } of this.lines) this.object.add(new THREE.Mesh(cable(line), new THREE.MeshLambertMaterial({ color: look.cable })));
  }

  update(time: number) {
    this.lines.forEach(({ line }, k) => this.cabins[k].forEach((handle, i) => {
      const { x, y, z, yaw } = line.cabinAt(i, time);
      this.field.move(handle, { x, y, z, yaw });
    }));
  }
}

/** Both sides of the loop, and the halves of it that lie round the wheels. */
function cable(line: CableLine): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [], add = (t: number, right: number) => { const p = line.beside(t, right, HANGS); points.push(new THREE.Vector3(p.x, p.y, p.z)); };
  for (let t = 0; t < line.span; t += 1.5) add(t, ASIDE);
  for (let a = 0; a < Math.PI; a += 0.3) add(line.span + Math.sin(a) * ASIDE, Math.cos(a) * ASIDE);
  for (let t = line.span; t > 0; t -= 1.5) add(t, -ASIDE);
  for (let a = 0; a < Math.PI; a += 0.3) add(-Math.sin(a) * ASIDE, -Math.cos(a) * ASIDE);
  const n = points.length, position: number[] = [], index: number[] = [], R = 0.045;
  points.forEach((p, i) => {
    const way = points[(i + 1) % n].clone().sub(points[(i + n - 1) % n]).normalize(), side = new THREE.Vector3(-way.z, 0, way.x).normalize(), up = side.clone().cross(way);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2, q = p.clone().addScaledVector(side, Math.cos(a) * R).addScaledVector(up, Math.sin(a) * R); position.push(q.x, q.y, q.z); }
    for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + ((k + 1) % 4), c = ((i + 1) % n) * 4 + k, d = ((i + 1) % n) * 4 + ((k + 1) % 4); index.push(a, c, b, b, c, d); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
