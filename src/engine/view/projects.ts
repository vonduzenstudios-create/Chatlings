import * as THREE from 'three';
import type { Clip, Field } from '../../shared';
import type { Person } from '../feed';
import { PLANS, type Plaque, type ProjectId, type ProjectStatus } from '../sim/projects';
import { MOST_FLOORS, risen, SITES, towerFloor, towerHeight, type Part, type Scaffolding } from '../sim/sites';
import type { Celebration } from './celebration';

/** What the town builds together, on screen: it rises piece by piece between its scaffolding, and gets a plaque with the names of its builders. */

const ORDER: ProjectId[] = [...PLANS.map((p) => p.id), 'skytower'];
const BAY = 2.4, STOREY = 2;
/** When the hammer lands, in seconds into the clip, and how long that clip is. */
const LANDS_AT = 0.6, SWING = 1.1;
/** Nobody sees a splinter fly further away than this. */
const NEAR = 30;
const WOOD = 0xe3c08c;

/** The bronze face of a plaque: its size and how far it is from the middle of the stone, in metres. */
const FACE = { w: 2, h: 1.4, y: 1.35, out: 0.215 };
const PIXELS = 512;

interface Standing { part: Part; handle: number | null; share: number }
interface Sign { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>; stone: number | null; written: string }

export class ProjectsView {
  readonly object = new THREE.Group();
  private parts = new Map<ProjectId, Standing[]>();
  private floors: Standing[] = [];
  private signs = new Map<ProjectId, Sign>();
  /** Scaffolding, planks and stone round what they are building now. */
  private around: number[] = [];
  private aroundKey = '';
  /** Signposts at the sites whose turn is still to come. */
  private posts = new Map<ProjectId, number>();
  private top: number | null = null;
  private key = '';
  private swings = new Map<number, number>();

  constructor(private field: Field, private specks: Celebration) {
    for (const id of ORDER) {
      if (id !== 'skytower') this.parts.set(id, SITES[id].parts.map((part) => ({ part, handle: null, share: 0 })));
      const { x, y, z, yaw } = SITES[id].plaque;
      const canvas = document.createElement('canvas');
      canvas.width = FACE.w * PIXELS;
      canvas.height = FACE.h * PIXELS;
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      // The letters shine a little, or nobody could read them in the shade. All of them exist from the start, so that the shader is ready when the first one is needed.
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(FACE.w, FACE.h), new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.45, transparent: true, roughness: 0.7 }));
      mesh.position.set(x + Math.sin(yaw) * FACE.out, y + FACE.y, z + Math.cos(yaw) * FACE.out);
      mesh.rotation.y = yaw;
      mesh.visible = false;
      this.object.add(mesh);
      this.signs.set(id, { mesh, stone: null, written: '' });
    }
  }

  /** `eyes` are where the cameras are. */
  update(time: number, project: ProjectStatus | null, people: readonly Person[], clipOf: (id: number) => { clip: Clip; time: number } | null, eyes: readonly THREE.Vector3[], night: number) {
    if (!project) return;
    this.splinters(time, people, clipOf, eyes, night);
    const { built, share, plaques } = project;
    const key = `${built}|${Math.floor(share * 400)}|${JSON.stringify(plaques)}`;
    if (key === this.key) return;
    this.key = key;
    ORDER.forEach((id, i) => {
      for (const s of this.parts.get(id) ?? []) this.show(s, built > i ? 1 : built === i ? risen(s.part, share) : 0);
      this.post(id, built < i);
      this.write(id, plaques[id]);
    });
    const done = built - PLANS.length;
    if (done >= 0) this.tower(done, share);
    this.surround(project.id, Math.max(0, done), share);
  }

  private show(s: Standing, share: number) {
    if (share === s.share) return;
    s.share = share;
    if (share <= 0) {
      if (s.handle !== null) this.field.remove(s.handle);
      s.handle = null;
      return;
    }
    s.handle ??= this.field.add(s.part.model, s.part);
    this.field.grow(s.handle, share);
  }

  private tower(done: number, share: number) {
    for (let i = 0; i <= Math.min(done, MOST_FLOORS - 1); i++) this.show((this.floors[i] ??= { part: towerFloor(i + 1), handle: null, share: 0 }), i < done ? 1 : share);
    if (!done) return;
    // The crane stands on whatever is highest, and goes up with it.
    const from = towerHeight(done), { x, z, yaw } = SITES.skytower;
    const at = { x, y: from + (towerHeight(done + 1) - from) * share, z, yaw };
    if (this.top === null) this.top = this.field.add('sky_tower_top', at);
    else this.field.move(this.top, at);
  }

  private post(id: ProjectId, waiting: boolean) {
    const post = this.posts.get(id);
    if (waiting && post === undefined) this.posts.set(id, this.field.add('sign', { ...SITES[id].plaque, seed: 1 }));
    if (!waiting && post !== undefined) { this.field.remove(post); this.posts.delete(id); }
  }

  private surround(id: ProjectId, floors: number, share: number) {
    const { yard, scaffolding, h, y } = SITES[id];
    const high = floors ? towerHeight(floors + 1) - towerHeight(floors) : h;
    const rows = floors ? scaffolding.map((s) => ({ ...s, x: SITES[id].x + (s.x - SITES[id].x) * 0.83, z: SITES[id].z + (s.z - SITES[id].z) * 0.83, y: towerHeight(floors), top: high })) : scaffolding;
    /** Always one storey ahead of the building. */
    const storeys = (s: Scaffolding) => Math.min(Math.ceil(s.top / STOREY), 1 + Math.floor((share * high) / STOREY));
    const key = `${id}|${floors}|${rows.map(storeys).join()}`;
    if (key === this.aroundKey) return;
    this.aroundKey = key;
    for (const handle of this.around) this.field.remove(handle);
    this.around = yard.map((p, i) => this.field.add(p.model, { ...p, y, seed: i }));
    for (const s of rows) for (let level = 0; level < storeys(s); level++) for (let bay = 0; bay < s.bays; bay++) {
      const along = (bay - (s.bays - 1) / 2) * BAY;
      this.around.push(this.field.add('scaffold', { x: s.x + Math.cos(s.yaw) * along, y: s.y + level * STOREY, z: s.z - Math.sin(s.yaw) * along, yaw: s.yaw, seed: bay }));
    }
  }

  private write(id: ProjectId, plaque: Plaque | undefined) {
    const sign = this.signs.get(id)!, text = JSON.stringify(plaque ?? null);
    if (!plaque || text === sign.written) return;
    sign.written = text;
    sign.stone ??= this.field.add('plaque', { ...SITES[id].plaque, seed: 1 });
    sign.mesh.visible = true;
    engrave(sign.mesh.material.map as THREE.CanvasTexture, id === 'skytower' ? 'The sky tower' : `The ${PLANS.find((p) => p.id === id)!.name}`, plaque);
  }

  private splinters(time: number, people: readonly Person[], clipOf: (id: number) => { clip: Clip; time: number } | null, eyes: readonly THREE.Vector3[], night: number) {
    for (const p of people) {
      if (p.pose !== 'build' || !p.visible || !eyes.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < NEAR)) { this.swings.delete(p.id); continue; }
      const playing = clipOf(p.id);
      if (playing?.clip !== 'hammer') continue;
      const into = playing.time % SWING, before = this.swings.get(p.id) ?? into;
      this.swings.set(p.id, into);
      if (before >= LANDS_AT || into < LANDS_AT || p.id % 2) continue;
      const ahead = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
      this.specks.chips({ x: p.x + ahead.x * 0.6, y: p.y + 0.9, z: p.z + ahead.z * 0.6 }, ahead, time, WOOD, night);
    }
  }
}

/** Names come from strangers, so they are only ever drawn as text, and squeezed when they are long. */
function engrave(map: THREE.CanvasTexture, title: string, { names, builders }: Plaque) {
  const canvas = map.image as HTMLCanvasElement, g = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#fff3cf';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const font = (size: number, weight: number) => { g.font = `${weight} ${size}px 'Barlow Semi Condensed', 'Arial Narrow', 'Noto Sans', sans-serif`; };
  font(108, 700);
  g.fillText(title, w / 2, 88, w - 80);
  font(56, 500);
  g.fillText(builders === 1 ? 'Built by' : `Built by ${builders.toLocaleString('en')} people of the town`, w / 2, 176, w - 80);
  g.fillRect(w * 0.12, 222, w * 0.76, 4);
  const more = builders - names.length, columns = names.length > 6 ? 2 : 1, rows = Math.ceil(names.length / columns);
  const room = h - 250 - (more > 0 ? 80 : 20), step = Math.min(84, room / Math.max(1, rows));
  font(Math.min(68, step * 0.84), 600);
  names.forEach((name, i) => g.fillText(name, columns === 1 ? w / 2 : w * (i % 2 ? 0.74 : 0.26), 250 + step * (Math.floor(i / columns) + 0.5), w / columns - 50));
  font(52, 500);
  if (more > 0) g.fillText(`and ${more.toLocaleString('en')} more`, w / 2, h - 50, w - 80);
  map.needsUpdate = true;
}
