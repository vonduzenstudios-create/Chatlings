import * as THREE from 'three';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import type { RaceFacts } from '../../games/race/race';
import { FINISH, FLAME, stadiumSeats } from '../../run/stadium';
import { LAP, onTrack } from '../../run/track';
import type { Audience } from '../audience';
import type { GameView } from './index';

/**
 * What moves in the Town Stadium: the flame that burns out of the golden shoe day and night, the people in the stands,
 * and the board over the line. A few people always sit there to watch the training. For the race everybody comes.
 */

/** The share of the seats that is taken on an ordinary day, in the straight stand and downstairs in the curved one. Nobody goes upstairs then. */
const DAILY = [0.16, 0.09, 0];

const BOARD = { w: 1024, h: 288 };

/** One tongue of the flame, from its foot to its tip. */
function flame(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const shape = new THREE.LatheGeometry([[0.05, 0], [1.05, 0.05], [1.5, 0.14], [1.62, 0.26], [1.35, 0.44], [0.9, 0.64], [0.45, 0.83], [0, 1]].map(([r, y]) => new THREE.Vector2(r, y)), 18), all = 3;
  const g = new THREE.InstancedBufferGeometry();
  g.index = shape.index;
  g.setAttribute('position', shape.getAttribute('position'));
  g.setAttribute('layer', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: all }, (_, i) => i)), 1));
  g.instanceCount = all;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, night: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float time;
      attribute float layer;
      varying float up, own;
      void main() {
        up = position.y;
        own = layer;
        float small = 1. - layer * .27, t = time * 1.7 + layer * 2.3;
        vec3 p = vec3(position.x * small, position.y * (9.4 - layer * 2.5) * (1. + .09 * sin(time * 7.3 + layer) + .06 * sin(time * 11.9)), position.z * small);
        float lick = up * up;
        p.x += (sin(up * 5.5 - t * 4.1) * .55 + sin(up * 11. - t * 7.) * .22) * lick + lick * 1.1;
        p.z += (sin(up * 4.7 - t * 3.3 + 1.7) * .5 + sin(up * 9. - t * 6.1) * .2) * lick;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float night;
      varying float up, own;
      void main() {
        vec3 color = own < .5 ? mix(vec3(1., .47, .1), vec3(.93, .2, .05), up) : own < 1.5 ? mix(vec3(1., .74, .2), vec3(1., .46, .08), up) : mix(vec3(1., .97, .74), vec3(1., .8, .3), up);
        gl_FragColor = vec4(color * (1. + night * .25), (own < .5 ? .84 : .94) * smoothstep(1., .82, up));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(FLAME.x, FLAME.y, FLAME.z + FLAME.back);
  mesh.frustumCulled = false;
  return mesh;
}

/** The light round the flame, which can be seen from everywhere at night. */
function glow(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!, g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,186,92,.85)');
  g.addColorStop(0.35, 'rgba(255,140,50,.28)');
  g.addColorStop(1, 'rgba(255,120,40,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.position.set(FLAME.x, FLAME.y + 4, FLAME.z + FLAME.back);
  s.scale.setScalar(26);
  return s;
}

export class RaceView implements GameView {
  readonly object = new THREE.Group();
  private fire = flame();
  private glow = glow();
  private stands: number[];
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private written = '';
  private readAt = -Infinity;

  constructor(private audience: Audience) {
    const { west, lower, upper } = stadiumSeats();
    this.stands = [west, lower, upper].map((seats, i) => audience.add(seats, { full: 0.92, seed: 60 + i }));
    this.stands.forEach((stand, i) => audience.fill(stand, DAILY[i]));
    Object.assign(this.canvas, { width: BOARD.w, height: BOARD.h });
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.write(['TOWN STADIUM', 'Once round the town'], false);
    const screen = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }), { x, z, heading } = onTrack(0, 0), { w, h } = FINISH.board;
    for (const turn of [0, Math.PI]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, FINISH.under + 0.25 + h / 2, 0.33), screen);
      face.position.set(x, 0, z);
      face.rotation.y = heading + turn;
      this.object.add(face);
    }
    this.object.add(this.fire, this.glow);
  }

  update(_dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    const { uniforms } = this.fire.material;
    uniforms.time.value = time % 3600;
    uniforms.night.value = night;
    this.glow.material.opacity = (0.05 + 0.95 * night) * (0.92 + 0.08 * Math.sin(time * 9.1));
    const facts = game?.facts as RaceFacts | null | undefined, { audience, stands } = this;
    stands.forEach((stand, i) => audience.fill(stand, game && game.stage !== 'won' ? 1 : DAILY[i]));
    // They warm up for the start, watch the board while the field is away, and are on their feet for the finish.
    let mood = game ? 0.18 : 0.04;
    if (facts) {
      const { goAt, lead, wonAt } = facts, left = LAP - lead;
      if (wonAt !== null) mood = time < wonAt + 14 ? 1 : 0.5;
      else if (time < goAt) mood = 0.3 + 0.35 * Math.max(0, 1 - (goAt - time) / 6);
      else mood = Math.max(0.16, 1 - (time - goAt) / 9, left < 130 ? 1 - left / 260 : 0);
    }
    for (const stand of stands) audience.cheer(stand, mood);
    if (time < this.readAt + 0.5 && time > this.readAt) return;
    this.readAt = time;
    this.write(this.lines(time, facts, game, people), !!facts && time > facts.goAt);
  }

  private lines(time: number, facts: RaceFacts | null | undefined, game: GameStatus | null, people: readonly Person[]): string[] {
    if (!facts) return game ? ['TOWN RACE', `${game.entered.toLocaleString('en')} at the start`] : ['TOWN STADIUM', 'Once round the town'];
    if (time < facts.goAt) return ['TOWN RACE', time > facts.goAt - 3 ? `Starts in ${Math.ceil(facts.goAt - time)}` : `${game!.entered.toLocaleString('en')} at the start`];
    const names = facts.front.map((id, i) => `${i + 1}  ${people[id]?.name ?? ''}`), left = Math.ceil((LAP - facts.lead) / 10) * 10;
    return [facts.wonAt !== null ? 'FINISH' : `${left} m`, ...names];
  }

  /** The first line is large on the left while the race is on, with the three in front beside it. */
  private write(lines: string[], racing: boolean) {
    const key = lines.join('\n');
    if (key === this.written) return;
    this.written = key;
    const c = this.canvas.getContext('2d')!, { w, h } = BOARD;
    c.fillStyle = '#16233c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#d8492f';
    c.fillRect(0, h - 14, w, 14);
    c.textBaseline = 'middle';
    const text = (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, room: number) => {
      c.font = `700 ${size}px "Barlow Semi Condensed", sans-serif`;
      c.fillStyle = color;
      c.textAlign = align;
      c.fillText(s, x, y, room);
    };
    if (racing) {
      text(lines[0], 180, h / 2 - 6, 118, '#ffd98c', 'center', 330);
      lines.slice(1).forEach((s, i) => text(s, 372, 52 + i * 84, 78, ['#ffe08a', '#f7f4ea', '#eab08a'][i], 'left', w - 400));
    } else {
      text(lines[0], w / 2, 104, 138, '#ffe9b0', 'center', w - 60);
      text(lines[1], w / 2, 216, 74, '#9fd8d2', 'center', w - 60);
    }
    this.texture.needsUpdate = true;
  }
}
