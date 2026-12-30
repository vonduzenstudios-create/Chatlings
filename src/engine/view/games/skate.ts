import * as THREE from 'three';
import { BAY, DEEP_END } from '../../../models/catalogue';
import type { Models } from '../../../shared';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { UP, type SkateFacts } from '../../games/skate/skate';
import { clamp, ease, FLOOD, floorY, FOAM, FORECOURT, HINGE, JUDGES, LIFT, liftY, POOL, profile, RAMP, SPOUT, STAIRS, TOWER, waterQ, waterY } from '../../skate/pool';
import { arcSeats } from '../../sim/seats';
import type { Audience } from '../audience';
import type { Celebration } from '../celebration';
import type { GameView } from '.';
import { Puffs } from './puffs';
import {
  Board, boardShape, bowlShape, cageShape, chrome, duckShape, FONT, GATE, graffiti, handleShape, hatShape, jetPaint, jetShape, leafShape, LUMPS, lumpShape, plugShape, SCREEN, screenShape, shaftShape, spoutShape, TAP, tapShape,
  tiles, waterPaint, waterShape, type Shared,
} from './skateProps';

/** The Deep End. It stands there all the time. The tap, the ramp, the lift and the judges only have work to do during the event. */

/** Metres from which the smaller parts can be seen. */
const DETAILS = 420;
/** How far the end of the ramp is folded up when it isn't needed, and how long it takes to come down. */
const FOLDED = 1.75, COMES_DOWN = 4;
const LOOSE = 40;
const FOAMY = ['#ffffff', '#e8f8ff'].map((c) => new THREE.Color(c)), DUSTY = ['#e9f3f2', '#c9dedd'].map((c) => new THREE.Color(c)), GOLD = new THREE.Color('#ffd23f'), HOT = new THREE.Color('#ff6f91');
const DECKS = ['#ff5d73', '#ffc83d', '#3ec6e0', '#8f6bff', '#5fd068', '#ff8a3d', '#ff77c8', '#f4f1e8'].map((c) => new THREE.Color(c));

/** Someone's board, on its own way down. */
interface Loose { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; turn: number; until: number }

export class SkateView implements GameView {
  readonly object = new THREE.Group();
  private shared: Shared = { time: { value: 0 }, night: { value: 0 }, wet: { value: 0 }, water: { value: 0 }, drain: { value: 0 } };
  private light = { value: 0 };
  private paint = paint(this.light);
  private chrome = chrome();
  private small = new THREE.Group();
  private water: THREE.Mesh;
  private reach = { value: 1 };
  private stream: THREE.Mesh;
  private gush: THREE.Mesh;
  private handles: THREE.Mesh[];
  private leaf = this.mesh(leafShape());
  private cage = this.mesh(cageShape());
  private plug = this.mesh(plugShape());
  private ducks: THREE.Group[] = [];
  private cards: Board[] = [];
  private lumps = new THREE.InstancedMesh(lumpShape(), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#cfe6f2', emissiveIntensity: 0.42 }), LUMPS.length);
  private boards = new THREE.InstancedMesh(boardShape(), this.paint, LOOSE);
  private loose: Loose[] = Array.from({ length: LOOSE }, () => ({ x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, turn: 0, until: -1 }));
  private nextLoose = 0;
  private screen = new Board(SCREEN.wide, SCREEN.high, 1024, 506);
  private puffs = new Puffs();
  private poses = new Map<number, string>();
  private stands: number[];
  private folded = 1;
  private bobs = 0;
  private marked = '';
  private put = new THREE.Object3D();

  constructor(models: Models, private celebration: Celebration, private audience: Audience) {
    this.build(models);
    const { stands, pieces } = DEEP_END, seats = (from: number, to: number) => arcSeats({ x: POOL.x, z: POOL.z, ...stands, r: stands.r + 0.62, from: (from - 0.47) * BAY_ARC, to: (to + 0.47) * BAY_ARC, apart: 0.8 });
    const [a, b] = [pieces.indexOf('stand'), pieces.lastIndexOf('stand')];
    this.stands = [seats(a, a + 2), seats(a + 3, a + 4), seats(a + 5, a + 6), seats(b - 2, b)].map((s, i) => audience.add(s, { full: 0.85, seed: i + 70 }));

    const { object, small } = this, middle = new THREE.Group();
    middle.position.set(POOL.x, 0, POOL.z);
    const bowl = new THREE.Mesh(bowlShape(), tiles(this.shared, graffiti()));
    bowl.receiveShadow = true;
    // The pit under the plughole.
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(POOL.hole, POOL.hole * 0.8, 1.2, 28, 1, true), new THREE.MeshLambertMaterial({ color: '#12303c', side: THREE.BackSide }));
    hole.position.y = floorY(POOL.hole) - 0.6;
    const dark = new THREE.Mesh(new THREE.CircleGeometry(POOL.hole, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#050d12' }));
    dark.position.y = floorY(POOL.hole) - 1.2;
    this.water = new THREE.Mesh(waterShape(), waterPaint(this.shared, this.reach));
    this.water.renderOrder = 1;
    this.water.frustumCulled = false;
    this.stream = new THREE.Mesh(jetShape(), jetPaint(this.shared));
    this.stream.position.set(0, TAP.y - 0.2, TAP.out);
    this.handles = [handleShape(true), handleShape(false)].map((g, i) => {
      const h = this.mesh(g, this.chrome);
      h.position.set(TAP.handles[i], TAP.high + 2.3, TAP.base);
      return h;
    });
    this.plug.position.y = floorY(POOL.hole) - 0.02;
    middle.add(bowl, hole, dark, this.water, this.stream, this.mesh(tapShape(), this.chrome), ...this.handles, this.plug);

    this.gush = new THREE.Mesh(jetShape(), jetPaint(this.shared));
    this.gush.position.set(SPOUT.x, SPOUT.y, SPOUT.z);
    this.gush.rotation.set(-1.15, SPOUT.a, 0, 'YXZ');
    this.gush.scale.set(3, 9, 3);
    const { x: u, y } = RAMP[HINGE];
    this.leaf.position.set(POOL.x - u, y, POOL.z);
    this.cage.position.set(LIFT.x, liftY(0), LIFT.z);
    this.lumps.boundingSphere = new THREE.Sphere(new THREE.Vector3(FOAM.x, 1, FOAM.z), FOAM.r + 2);
    this.boards.frustumCulled = false;
    this.boards.castShadow = true;
    LUMPS.forEach((_, i) => this.lumps.setMatrixAt(i, this.put.matrix));
    for (let i = 0; i < LOOSE; i++) this.boards.setColorAt(i, DECKS[i % DECKS.length]);

    const tower = this.mesh(screenShape()), east = Math.PI / 2;
    tower.position.set(POOL.x + SCREEN.out, 0, POOL.z);
    tower.rotation.y = -east;
    this.screen.mesh.position.set(0, SCREEN.y + SCREEN.high / 2, 0.06);
    tower.add(this.screen.mesh);
    this.judges();
    small.add(this.cage, this.lumps, this.boards, ...this.ducks);
    object.add(middle, this.gush, this.leaf, this.mesh(spoutShape()), this.mesh(shaftShape()), tower, small, ...this.names(), this.puffs.object);
    this.water.visible = this.stream.visible = this.gush.visible = false;
  }

  private mesh(g: THREE.BufferGeometry, paint: THREE.Material = this.paint) {
    const m = new THREE.Mesh(g, paint);
    m.castShadow = m.receiveShadow = true;
    return m;
  }

  /** Everything that never moves is built like the houses of the town. */
  private build({ field }: Models) {
    DEEP_END.pieces.forEach((piece, i) => {
      const a = i * BAY_ARC;
      field.add(`deep_end_${piece}`, { x: POOL.x + Math.sin(a) * BAY.origin, y: 0, z: POOL.z + Math.cos(a) * BAY.origin, yaw: a + Math.PI });
    });
    const edge = { x: POOL.x - TOWER.edge, y: 0, z: POOL.z, yaw: 0 };
    field.add('deep_end_tower', edge);
    field.add('deep_end_ramp', edge);
    field.add('deep_end_stairs', { x: POOL.x, y: 0, z: STAIRS.foot, yaw: 0 });
    field.add('deep_end_gateway', { x: GATE.x, y: FORECOURT.y, z: GATE.z, yaw: 0 });
    field.add('deep_end_yard', { x: (FORECOURT.x0 + FORECOURT.x1) / 2, y: 0, z: FORECOURT.z0, yaw: 0 });
    for (const j of JUDGES) field.add('judge_chair', { x: POOL.x + Math.sin(j.a) * j.r, y: POOL.rim, z: POOL.z + Math.cos(j.a) * j.r, yaw: j.a + Math.PI });
    for (const [x, z, seed] of [[-358, 47.6, 1], [-331, 47.4, 2], [-292, 47.4, 3], [-284, 58.2, 4], [-256.4, 47.6, 5], [-363.6, 57, 6]]) field.add('tree_palm', { x, y: FORECOURT.y - 0.1, z, yaw: seed * 1.3, scale: 1.25, seed });
  }

  private judges() {
    JUDGES.forEach((j, i) => {
      const g = new THREE.Group(), card = new Board(1.75, 1.75, 192, 192, true);
      g.position.set(POOL.x + Math.sin(j.a) * j.r, POOL.rim + DEEP_END.chair + 0.16, POOL.z + Math.cos(j.a) * j.r);
      g.rotation.y = j.a + Math.PI;
      g.scale.setScalar(1.45);
      card.mesh.position.set(0, 3.35, 0.95);
      g.add(this.mesh(duckShape()), this.mesh(hatShape(i)), card.mesh);
      this.ducks.push(g);
      this.cards.push(card);
    });
  }

  /** The name over the way in, to be read from both sides. */
  private names() {
    return [0, Math.PI].map((yaw) => {
      const sign = new Board(16, 2.5, 1024, 160);
      sign.draw('name', (c, w, h) => {
        c.fillStyle = '#24415f';
        c.fillRect(0, 0, w, h);
        c.font = `900 118px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineWidth = 14;
        c.strokeStyle = '#f0705a';
        c.strokeText('THE DEEP END', w / 2, h / 2 + 8, w - 50);
        c.fillStyle = '#ffe9a8';
        c.fillText('THE DEEP END', w / 2, h / 2 + 8, w - 50);
      });
      sign.mesh.position.set(GATE.x, FORECOURT.y + 10.02, GATE.z + Math.cos(yaw) * 0.32);
      sign.mesh.rotation.y = yaw;
      return sign.mesh;
    });
  }

  // --- Once a frame ---------------------------------------------------------

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    const { shared } = this, f = game && game.stage !== 'gathering' ? (game.facts as SkateFacts | null) : null;
    shared.time.value = time % 1000;
    shared.night.value = night;
    this.light.value = night * 0.32;
    this.chrome.color.setScalar(1 - 0.62 * night);
    this.puffs.update(time, night);
    const since = f?.tapAt != null ? time - f.tapAt : null;
    this.flood(dt, time, since);
    this.machinery(dt, time, f, game);
    this.drawScreen(game, f, people);
    this.moods(time, game, f);
    this.bob(time);
    this.happens(dt, time, people, game);
  }

  private flood(dt: number, time: number, since: number | null) {
    const { shared, water, stream, gush, handles } = this, y = since === null ? null : waterY(since);
    const open = since === null ? 0 : clamp(since / (FLOOD.comes - 0.6), 0, 1) * (1 - clamp((since - FLOOD.sinks + 1) / 1.6, 0, 1));
    // It takes three pulls to get them moving at all.
    const pulls = open < 1 ? Math.floor(open * 3) / 3 + ease(((open * 3) % 1) * 1.6) / 3 : 1;
    handles.forEach((h, i) => { h.rotation.y = (i ? -1 : 1) * pulls * Math.PI * 1.5; });
    shared.wet.value += ((since !== null && since > FLOOD.comes && since < 75 ? 1 : 0) - shared.wet.value) * Math.min(1, dt * (since !== null && since < 12 ? 1.4 : 0.15));
    water.visible = y !== null;
    if (y !== null) {
      water.position.y = y;
      this.reach.value = profile(waterQ(y)).r + 0.4;
      shared.water.value = y;
      shared.drain.value = ease((since! - FLOOD.full + 0.6) / 2);
    }
    const falls = since !== null && since > FLOOD.comes - 0.5 && since < FLOOD.sinks + 0.6;
    stream.visible = falls;
    if (falls) {
      const drop = ease((since! - FLOOD.comes + 0.5) / 0.7), long = Math.max(0.1, (TAP.y - (y ?? floorY(30)) + 0.3) * drop), wide = 2.7 * (1 - 0.8 * ease((since! - FLOOD.sinks) / 0.6));
      stream.scale.set(wide, long, wide);
      if (drop === 1) for (let i = 0; i < 3; i++) this.spray(POOL.x + (Math.random() - 0.5) * 3, (y ?? 2) + 0.2, POOL.z + TAP.out + (Math.random() - 0.5) * 3, time, 5, 1.1);
    }
    gush.visible = since !== null && since > FLOOD.full + 1 && since < FLOOD.gone + 1.5;
    if (gush.visible) {
      const k = ease((since! - FLOOD.full - 1) / 0.6) * (1 - ease((since! - FLOOD.gone) / 1.5));
      gush.scale.set(3.2 * k, 9, 3.2 * k);
      if (Math.random() < 0.7) this.spray(FOAM.x + (Math.random() - 0.5) * 6, FOAM.y + 0.4, FOAM.z + (Math.random() - 0.5) * 6, time, 4, 0.9);
    }
  }

  private spray(x: number, y: number, z: number, time: number, up: number, size: number) {
    const a = Math.random() * 6.3, out = 1 + Math.random() * 3;
    this.puffs.add({ x, y, z }, { x: Math.sin(a) * out, y: up * (0.4 + Math.random() * 0.6), z: Math.cos(a) * out }, FOAMY[Math.random() < 0.5 ? 0 : 1], 0.7, time, 0.7 + Math.random() * 0.5, size, 9.8);
  }

  private machinery(dt: number, time: number, f: SkateFacts | null, game: GameStatus | null) {
    const up = f?.liftAt != null ? time - f.liftAt : null;
    // Down in time for the first of them, with a bounce at the end.
    const goal = up !== null && up > 0.8 ? 0 : 1, v = dt / COMES_DOWN;
    this.folded = clamp(this.folded + (goal > this.folded ? v : -v), 0, 1);
    const k = this.folded, bounce = k < 0.25 && !goal ? Math.abs(Math.sin(k * 40)) * k * 0.12 : 0;
    this.leaf.rotation.z = (ease(k) + bounce) * FOLDED;
    this.plug.visible = k < 0.6;
    this.cage.position.y = up === null ? liftY(0) : liftY(clamp((up - 0.6) / (UP - 1.6), 0, 1));

    const last = f?.jumps.at(-1), marks = last?.marks ?? [], shown = marks.length ? time - (game?.partAt ?? time) : -1;
    this.cards.forEach((card, i) => {
      const { mesh } = card, own = shown - 0.35 - i * 0.7;
      mesh.visible = own > 0;
      if (!mesh.visible) return;
      const mark = marks[i];
      card.draw(`${mark}`, (c, w, h) => {
        c.fillStyle = '#fdfaf2';
        c.beginPath();
        c.roundRect(4, 4, w - 8, h - 8, 26);
        c.fill();
        c.lineWidth = 12;
        c.strokeStyle = mark >= 8 ? '#5fae5b' : mark >= 5 ? '#f0a03a' : '#d9483b';
        c.stroke();
        c.fillStyle = '#24415f';
        c.font = `900 ${Number.isInteger(mark) ? 118 : 88}px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(mark), w / 2, h / 2 + 6);
      });
      const pop = Math.min(1, own / 0.22);
      mesh.scale.setScalar(pop * (1 + 0.25 * Math.sin(Math.min(1, own / 0.45) * Math.PI)));
      mesh.rotation.z = 0.12 * Math.sin(time * 5 + i * 2) * Math.exp(-own);
    });
    const key = `${last?.id}${marks.length}`;
    if (last && marks.length && key !== this.marked) {
      this.marked = key;
      const total = marks.reduce((a, b) => a + b, 0);
      if (total >= 21) this.celebration.confetti({ x: POOL.x + 47, y: POOL.rim + 10, z: POOL.z }, time + 1.8, 1, 260, 9);
    }
    // They sit still, but not very: a nod now and then, and a lot more when somebody is up in the air.
    const wild = game?.part.startsWith('air') || shown > 1.6 ? 1 : 0;
    this.bobs += (wild - this.bobs) * Math.min(1, dt * 4);
    this.ducks.forEach((d, i) => {
      const beat = time * (3 + this.bobs * 5) + i * 2;
      d.rotation.z = Math.sin(beat) * (0.02 + 0.08 * this.bobs);
      d.position.y = POOL.rim + DEEP_END.chair + 0.16 + Math.abs(Math.sin(beat)) * 0.3 * this.bobs;
    });
  }

  private drawScreen(game: GameStatus | null, f: SkateFacts | null, people: readonly Person[]) {
    const jumps = f?.jumps ?? [], final = f?.final ?? [], part = game?.part.split('-')[0] ?? '';
    const name = (id: number) => people[id]?.name ?? '';
    const say = (key: string, small: string, big: string, color: string) => this.screen.draw(key, (c, w, h) => {
      backdrop(c, w, h);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#7ff5e4';
      c.font = `900 62px ${FONT}`;
      c.fillText(small, w / 2, 96, w - 80);
      c.fillStyle = color;
      c.font = `900 ${big.length > 7 ? 150 : 250}px ${FONT}`;
      c.fillText(big, w / 2, h / 2 + 56, w - 70);
    });
    if (!game) return say('idle', 'EVERYBODY WELCOME', '!skate', '#ffd23f');
    if (game.stage === 'gathering') return say('open', 'THE BIG SHRED', '!shred', '#ffd23f');
    if (!final.length) {
      if (part === 'tap') return say('tap', 'WHO TOUCHED', 'THE TAP?', '#ff6f91');
      if (part === 'flood') return say('flood', 'KEEP GOING ROUND', 'HOLD ON!', '#ff6f91');
      return say(`left${game.left}`, 'STILL ROLLING', game.left.toLocaleString('en'), '#ffffff');
    }
    const rows = final.map((id) => ({ id, j: jumps.find((j) => j.id === id) })).map(({ id, j }) => ({ id, total: j?.marks.length ? j.marks.reduce((a, b) => a + b, 0) : null, now: jumps.at(-1)?.id === id && !j?.marks.length }))
      .sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
    this.screen.draw(rows.map((r) => `${r.id}${r.total}${r.now}`).join(), (c, w, h) => {
      backdrop(c, w, h);
      c.textBaseline = 'middle';
      c.textAlign = 'center';
      c.fillStyle = '#7ff5e4';
      c.font = `900 52px ${FONT}`;
      c.fillText('OFF THE TOWER', w / 2, 56);
      rows.forEach((r, i) => {
        const y = 146 + i * 96;
        if (r.now) { c.fillStyle = 'rgba(255,111,145,.35)'; c.fillRect(24, y - 44, w - 48, 88); }
        c.fillStyle = i === 0 && r.total !== null ? '#ffd23f' : '#ffffff';
        c.font = `900 60px ${FONT}`;
        c.textAlign = 'left';
        c.fillText(name(r.id), 52, y, 690);
        c.textAlign = 'right';
        c.fillText(r.total === null ? (r.now ? '...' : '') : r.total.toFixed(1), w - 52, y);
      });
    });
  }

  private moods(time: number, game: GameStatus | null, f: SkateFacts | null) {
    const part = game?.part.split('-')[0] ?? '', since = game ? time - game.partAt : 0, last = f?.jumps.at(-1);
    const mood = !game ? 0.05 : game.stage === 'won' ? 1 : game.stage === 'gathering' ? 0.15
      : part === 'wake' || part === 'ready' ? 0.4 : part === 'drop' ? (f?.jumps.length ? 0.25 : 0.9) : part === 'tap' ? 0.1 : part === 'air' ? 0.8
        : part === 'land' ? (last?.lands ? 1 : 0.1) : part === 'score' ? (last?.lands && since > 1.6 ? 1 : 0.3) : 0.55;
    this.stands.forEach((s) => {
      this.audience.fill(s, game ? 1 : 0.04);
      this.audience.cheer(s, mood);
    });
  }

  private bob(time: number) {
    const { put, lumps } = this;
    if (!this.small.visible) return;
    LUMPS.forEach((l, i) => {
      const up = 0.16 * Math.sin(time * 0.9 + l.at);
      put.position.set(FOAM.x + l.x, FOAM.y - 0.35 + up, FOAM.z + l.z);
      put.rotation.set(0, l.at, 0);
      put.scale.set(l.r, l.r * (0.72 + 0.08 * Math.sin(time * 0.7 + l.at * 2)), l.r);
      put.updateMatrix();
      lumps.setMatrixAt(i, put.matrix);
    });
    lumps.instanceMatrix.needsUpdate = true;
  }

  /** Boards that go their own way, dust, spray and foam, from what people are doing. */
  private happens(dt: number, time: number, people: readonly Person[], game: GameStatus | null) {
    const { poses, loose, put, boards } = this;
    let budget = 24;
    for (const p of people) {
      if (Math.abs(p.x - POOL.x) > 64 || p.z < 46 || p.z > 172 || !p.visible) continue;
      const was = poses.get(p.id);
      if (p.pose !== was) {
        poses.set(p.id, p.pose);
        if (was?.startsWith('skate') && (p.pose === 'tumble' || p.pose === 'swim')) {
          const l = loose[(this.nextLoose = (this.nextLoose + 1) % LOOSE)], speed = 7;
          Object.assign(l, { x: p.x, y: p.y + 0.4, z: p.z, vx: Math.sin(p.yaw) * speed + Math.random() * 3 - 1.5, vy: 3.5 + Math.random() * 2.5, vz: Math.cos(p.yaw) * speed + Math.random() * 3 - 1.5, spin: 6 + Math.random() * 9, turn: p.yaw, until: time + 4.5 });
          boards.setColorAt(this.nextLoose, DECKS[(p.id * 7) % DECKS.length]);
          if (boards.instanceColor) boards.instanceColor.needsUpdate = true;
          if (budget-- > 0) for (let i = 0; i < 6; i++) this.puffs.add({ x: p.x, y: p.y + 0.3, z: p.z }, { x: (Math.random() - 0.5) * 5, y: 0.8 + Math.random() * 1.8, z: (Math.random() - 0.5) * 5 }, DUSTY[i % 2], 0.6, time, 0.6 + Math.random() * 0.4, 0.7);
          if (budget > 10) this.celebration.burst({ x: p.x, y: p.y + 0.8, z: p.z }, time, GOLD, 0.18, FOAMY[0]);
        } else if (p.pose === 'tumble' && was !== undefined && p.z < 75) {
          // Out of the pipe.
          for (let i = 0; i < 7; i++) this.spray(SPOUT.x, SPOUT.y - 0.4, SPOUT.z, time, 3, 0.8);
        } else if (p.pose === 'hide' && p.z < 75) for (let i = 0; i < 12; i++) this.spray(p.x, FOAM.y + 0.4, p.z, time, 7, 0.9);
      }
      if (p.pose === 'swim' && Math.random() < dt * 3) this.spray(p.x, p.y + 1.2, p.z, time, 1.6, 0.6);
      else if (p.pose === 'slide' && this.shared.wet.value > 0.3 && Math.random() < dt * 6) this.spray(p.x, p.y + 0.2, p.z, time, 2.4, 0.4);
      // Wheels on wet tiles.
      else if (this.shared.wet.value > 0.4 && p.board && p.pose.startsWith('skate') && budget > 0 && Math.random() < dt * 2.5) this.spray(p.x, p.y + 0.1, p.z, time, 1.4, 0.35);
      if (game?.part.startsWith('air') && p.y > POOL.rim + 2 && p.id === (game.facts as SkateFacts).jumps.at(-1)?.id && Math.random() < dt * 30) this.puffs.add({ x: p.x, y: p.y + 0.4, z: p.z }, { x: 0, y: 0, z: 0 }, Math.random() < 0.5 ? GOLD : HOT, 0.8, time, 0.7, 0.5);
    }
    loose.forEach((l, i) => {
      if (time < l.until) {
        l.vy -= 13 * dt;
        l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
        const dx = l.x - POOL.x, dz = l.z - POOL.z, d = Math.hypot(dx, dz) || 1, floor = floorAt(d);
        if (d > POOL.r - 1.2) { l.x = POOL.x + (dx / d) * (POOL.r - 1.2); l.z = POOL.z + (dz / d) * (POOL.r - 1.2); l.vx *= -0.2; l.vz *= -0.2; }
        if (l.y < floor + 0.02) {
          l.y = floor + 0.02;
          l.vy = Math.abs(l.vy) > 2 ? Math.abs(l.vy) * 0.35 : 0;
          l.spin *= 0.6;
          // It rolls down to the hole like everything else.
          l.vx += (-(dx / d) * 4 - l.vx) * Math.min(1, dt * 1.2);
          l.vz += (-(dz / d) * 4 - l.vz) * Math.min(1, dt * 1.2);
        }
        l.turn += l.spin * dt;
        put.position.set(l.x, l.y, l.z);
        put.rotation.set(l.y > floor + 0.1 ? l.turn : 0, l.turn, 0);
        put.scale.setScalar(Math.min(1, (l.until - time) * 3));
      } else {
        put.position.set(0, -60, 0);
        put.scale.setScalar(0.0001);
      }
      put.updateMatrix();
      boards.setMatrixAt(i, put.matrix);
    });
    boards.instanceMatrix.needsUpdate = true;
  }

  prepare(camera: THREE.PerspectiveCamera) {
    this.small.visible = Math.hypot(camera.position.x - POOL.x, camera.position.z - POOL.z) < DETAILS;
  }
}

const BAY_ARC = (Math.PI * 2) / BAY.count;
const floorAt = (r: number) => { let q = r; for (let i = 0; i < 3; i++) q += r - profile(q).r; return profile(Math.max(POOL.hole, q)).y; };

function backdrop(c: CanvasRenderingContext2D, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#123448');
  g.addColorStop(1, '#0b1f33');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(127,245,228,.05)';
  for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 3);
}

/** One material for everything that moves, so that it is ready from the start. The colours come from the shapes. After dark it is lit up. */
function paint(light: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.lit = light;
    sh.fragmentShader = `uniform float lit;\n${sh.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * lit;');
  };
  return m;
}
