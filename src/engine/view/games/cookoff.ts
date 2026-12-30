import * as THREE from 'three';
import { createDome, createPass, withFeatures } from '../../../models';
import { propMaterial, propShape } from '../../../models/fine/props';
import { C, darker, Glow, lit, metal } from '../../../models/kit/paint';
import type { Sculpt } from '../../../models/kit/sculpt';
import { noGear, type Clip, type Models } from '../../../shared';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { cartAt, stepAt, type CookoffFacts } from '../../games/cookoff/gaze';
import { KITCHEN, LOW, PASS, passAngle, polar, POT, SLICE } from '../../games/cookoff/kitchen';
import { OPENING } from '../../games/cookoff/cookoff';
import { TEAMS } from '../../games/paintball/field';
import { arcSeats } from '../../sim/seats';
import type { Audience } from '../audience';
import { Bits } from './cheese';
import { ChefView } from './gorgon';
import type { GameView } from './index';

/** What only happens in the Gorgon's Kitchen during the cook-off: the chef under his lid, the counters of the teams and what is on them, and the porters with their carts. */

const color = (hex: string) => new THREE.Color(hex);
const RUBBLE = ['#8f928c', '#6f726e', '#b4b6ae'].map(color), DROPS = ['#bfeaff', '#8fd4f7', '#ffffff'].map(color), CRUMBS = ['#ffd23f', '#ff8a3d', '#fff3d0'].map(color);
/** The most porters that there are, and dishes that one counter shows. */
const PORTERS = 22, PLATES = 330, KINDS = 3;
/** Across and along a counter, and metres from one layer to the next. */
const ROWS = 3, WIDE = 11, LAYER = 0.2;
const LID = 4.9;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const soft = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** A plate with a burger, a pie or a whole roast on it. */
const dish = (kind: number) => (s: Sculpt) => {
  s.lathe(0, 0, 0, [[0.1, 0], [0.19, 0.022], [0.19, 0.03], [0.1, 0.012], [0, 0.012]], { c: C.white, shine: 0.4 }, { seg: 14 });
  if (kind === 0) { s.cyl(0, 0.012, 0, 0.11, 0.115, 0.045, 0xd9943f, { seg: 11 }); s.cyl(0, 0.055, 0, 0.125, 0.125, 0.02, C.leaf, { seg: 9 }); s.cyl(0, 0.07, 0, 0.115, 0.115, 0.035, 0x6b3420, { seg: 10 }); s.ball(0, 0.105, 0, [0.12, 0.075, 0.12], 0xe0a045, { seg: 11 }); }
  if (kind === 1) { s.cyl(0, 0.012, 0, 0.12, 0.145, 0.07, 0xc98437, { seg: 13 }); s.ball(0, 0.08, 0, [0.135, 0.045, 0.135], 0xefbd68, { seg: 12 }); s.ball(0, 0.125, 0, 0.028, 0xc8402f, { seg: 7 }); }
  if (kind === 2) { s.ball(0, 0.075, 0, [0.12, 0.072, 0.095], { c: 0xb9601f, shine: 0.5 }, { seg: 12 }); for (const k of [-1, 1]) { s.tube([[k * 0.07, 0.07, 0.03], [k * 0.13, 0.1, 0.08]], [0.032, 0.014], 0xa9531a, { seg: 6 }); s.ball(k * 0.137, 0.105, 0.088, 0.018, C.cream, { seg: 5 }); } for (let i = 0; i < 5; i++) s.ball(Math.sin(i * 1.26) * 0.135, 0.03, Math.cos(i * 1.26) * 0.135, 0.022, i % 2 ? C.red : C.leaf, { seg: 5 }); }
};
/** A serving trolley for statues. Whoever pushes it walks at -z, between its handles. */
function cart(s: Sculpt) {
  const steel = metal(0xbcc6cc, 0.7);
  s.box(0, 0.3, 0, 1.0, 0.1, 2.5, steel, { bevel: 0.03 });
  s.box(0, 0.39, 0, 0.9, 0.03, 2.4, C.woodLight, { bevel: 0.01 });
  s.box(0, 0.24, 1.24, 1.06, 0.2, 0.08, 0xc8402f, { bevel: 0.03 });
  for (const x of [-0.46, 0.46]) {
    s.tube([[x, 0.38, 1.1], [x, 0.62, 1.05], [x, 0.62, -0.9], [x, 0.38, -1.0]], 0.026, steel, { seg: 6, smooth: 10 });
    s.tube([[x * 0.7, 0.36, -1.1], [x * 0.62, 0.62, -1.4], [x * 0.6, 0.72, -1.9]], 0.028, C.ink, { seg: 6, smooth: 8 });
    for (const z of [-0.85, 0.85]) s.at(x * 1.02, 0.15, z, () => { s.cyl(0, -0.04, 0, 0.15, 0.15, 0.08, C.ink, { seg: 12 }); s.cyl(0, -0.05, 0, 0.07, 0.07, 0.1, steel, { seg: 8 }); }, { rz: Math.PI / 2 });
  }
  s.cyl(0.36, 0.62, 1.05, 0.05, 0.05, 0.05, C.ink, { seg: 7 });
  s.ball(0.36, 0.72, 1.05, 0.07, lit(0xffa52a, Glow.always), { seg: 8 });
  s.box(0, 0.12, 0, 0.5, 0.14, 1.4, darker(0xbcc6cc, 0.4), { bevel: 0.03 });
}

export class CookoffView implements GameView {
  readonly object = new THREE.Group();
  private clock = { uTime: { value: 0 }, uNight: { value: 0 } };
  private light = { value: 0 };
  private chef = new ChefView();
  private lid = createDome(LID, this.clock);
  private open = 0;
  /** A counter for each team, and a white one for when everybody cooks for themselves. */
  private counters = [...TEAMS.map((t) => t.color), '#f1ebdc'].map((c) => createPass(c, KITCHEN.pass, this.clock));
  private plates: THREE.InstancedMesh[];
  private shownPlates: number[] = [];
  private landed: number[] = [];
  private carts: THREE.InstancedMesh;
  private porters: { index: number; clip: Clip | '' }[];
  private stands: number[];
  private rubble = new Bits();
  private water = new Bits(new THREE.SphereGeometry(1, 5, 4));
  private crumbs = new Bits(new THREE.BoxGeometry(1, 0.4, 1));
  private stones = new Map<number, number>();
  private mood = 0;

  constructor(private models: Models, private audience: Audience) {
    const { x, z } = KITCHEN, material = propMaterial(this.light, 0.4);
    this.lid.position.set(x, KITCHEN.high + 0.03, z - LID);
    for (const c of this.counters) { c.position.set(x, 0, z); c.visible = false; }
    const many = (shape: THREE.BufferGeometry, most: number) => {
      const m = new THREE.InstancedMesh(shape, material, most);
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      for (let i = 0; i < most; i++) m.setMatrixAt(i, GONE);
      return m;
    };
    this.plates = Array.from({ length: KINDS }, (_, k) => many(propShape(dish(k), 1), Math.ceil((PLATES * TEAMS.length) / KINDS)));
    this.carts = many(propShape(cart, 0), PORTERS);
    // The porters are no players: they work here.
    this.porters = Array.from({ length: PORTERS }, (_, i) => {
      const look = withFeatures({ skin: ['#c68a5c', '#8a5a3c', '#f0c8a0', '#5f3d2a'][i % 4], head: ['quiff', 'bob', 'flat'][i % 3], hairColor: '#4a3020', topColor: '#7fd0de', legsColor: '#2f4a5a' });
      const index = models.crowd.add({ appearance: look, gear: noGear(), crew: true });
      models.crowd.setVisible(index, false);
      return { index, clip: '' };
    });
    // Four stands, from the way in round to the other side of it.
    const from = (LOW + 0.5) * SLICE + 0.03, to = Math.PI * 2 - from, { stands } = POT;
    this.stands = [0, 1, 2, 3].map((i) => audience.add(arcSeats({ x, z, ...stands, r: stands.r + 0.55, from: from + ((to - from) * i) / 4, to: from + ((to - from) * (i + 1)) / 4, apart: 0.82 }), { full: 0.8, seed: 70 + i }));
    this.object.add(this.chef.object, this.lid, ...this.counters, ...this.plates, this.carts, this.rubble.mesh, this.water.mesh, this.crumbs.mesh);
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    const facts = (game?.facts ?? null) as CookoffFacts | null;
    this.clock.uTime.value = time;
    this.clock.uNight.value = night;
    this.light.value = night * 0.12;
    this.raiseLid(dt, time, facts);
    const risen = facts ? clamp((time - facts.began - OPENING.lid - 0.5) / (OPENING.up - OPENING.lid)) : 0;
    this.chef.update(dt, time, facts, night, risen);
    this.serve(dt, facts);
    this.push(time, facts);
    this.crumble(game, people);
    this.watch(dt, time, game, facts);
    for (const b of [this.rubble, this.water, this.crumbs]) b.update(dt);
  }

  /** The lid is up while he comes out from under it, and at the end. In between it lies on the platter. */
  private raiseLid(dt: number, time: number, facts: CookoffFacts | null) {
    let wanted = 0;
    if (facts) {
      const p = stepAt(facts.walk, time), near = Math.hypot(p.x - KITCHEN.x, p.z - KITCHEN.z) < 9;
      wanted = time > facts.began + OPENING.lid && (time < facts.cook + 1 || near || time > facts.ends) ? 1 : 0;
    }
    this.open = clamp(this.open + Math.sign(wanted - this.open) * Math.min(Math.abs(wanted - this.open), dt / (wanted ? 1.5 : 2.2)));
    // It overshoots a little and falls back.
    const k = this.open, up = wanted ? soft(k) + Math.sin(k * Math.PI) * 0.06 : soft(k);
    this.lid.rotation.x = -up * 1.72;
  }

  private serve(dt: number, facts: CookoffFacts | null) {
    const teams = facts?.dishes.length ?? 0, alone = teams === 1;
    this.counters.forEach((c, i) => {
      const at = alone ? (i === TEAMS.length ? 0 : -1) : i < teams ? i : -1;
      c.visible = at >= 0;
      if (at >= 0) c.rotation.y = passAngle(at, teams);
    });
    let changed = false;
    for (let t = 0; t < TEAMS.length; t++) {
      const n = Math.min(PLATES, facts?.dishes[t] ?? 0), before = this.shownPlates[t] ?? 0;
      if (n !== before) {
        for (let j = Math.min(n, before); j < Math.max(n, before); j++) this.plate(t, j, teams, j < n ? 1 : 0);
        if (n > before && before + 12 > n) this.landed[t] = 1;
        this.shownPlates[t] = n;
        changed = true;
      }
      // The latest one drops onto the pile.
      if (this.landed[t] > 0) {
        this.landed[t] = Math.max(0, this.landed[t] - dt * 3.2);
        if (n) this.plate(t, n - 1, teams, 1, this.landed[t]);
        changed = true;
      }
    }
    if (changed) for (const p of this.plates) p.instanceMatrix.needsUpdate = true;
  }
  /** The j-th dish of a team, `up` in the air. */
  private plate(team: number, j: number, teams: number, size: number, up = 0) {
    const mesh = this.plates[(j + team) % KINDS], slot = team * Math.ceil(PLATES / KINDS) + Math.floor(j / KINDS);
    if (!size) return mesh.setMatrixAt(slot, GONE);
    const layer = Math.floor(j / (ROWS * WIDE)), k = (j * 7) % (ROWS * WIDE), row = k % ROWS, along = Math.floor(k / ROWS);
    const a = passAngle(team, teams) + ((along + 0.5) / WIDE - 0.5) * 2 * PASS.half * 0.94, p = polar(KITCHEN.pass + (row - 1) * 0.31, a);
    M.makeRotationY(a + j * 1.7).setPosition(p.x, 0.965 + layer * LAYER + up * up * 0.8, p.z);
    mesh.setMatrixAt(slot, M);
  }

  private push(time: number, facts: CookoffFacts | null) {
    const { crowd } = this.models, busy = new Set<number>();
    for (const h of facts?.hauls ?? []) {
      const c = cartAt(h, time), porter = this.porters[h.n];
      if (!c || !porter) continue;
      busy.add(h.n);
      this.carts.setMatrixAt(h.n, M.makeRotationY(c.yaw).setPosition(c.x, c.y, c.z));
      const back = 1.95;
      crowd.setVisible(porter.index, true);
      crowd.setTransform(porter.index, c.x - Math.sin(c.yaw) * back, c.y, c.z - Math.cos(c.yaw) * back, c.yaw);
      const clip: Clip = c.speed > 0 ? 'bear-run' : 'load';
      if (porter.clip !== clip) { porter.clip = clip; crowd.play(porter.index, clip, { fade: 0.2, speed: c.speed > 0 ? c.speed / 3.3 : 1.6 }); }
    }
    this.porters.forEach((p, n) => {
      if (busy.has(n) || p.clip === '') return;
      p.clip = '';
      crowd.setVisible(p.index, false);
      this.carts.setMatrixAt(n, GONE);
    });
    this.carts.instanceMatrix.needsUpdate = true;
  }

  /** Splinters of stone where somebody is caught, and water when they are soft again. */
  private crumble(game: GameStatus | null, people: readonly Person[]) {
    if (!game) return void this.stones.clear();
    for (const p of people) {
      if (!p.inEvent) continue;
      const before = this.stones.get(p.id) ?? 0;
      if (before === p.stone) continue;
      this.stones.set(p.id, p.stone);
      if (p.stone > before + 0.5) this.rubble.throw(p.x, p.y + 0.7, p.z, 8, 4, RUBBLE);
      else if (p.stone < before && p.visible) this.water.throw(p.x, p.y + 1.7, p.z, 6, 3.5, DROPS);
    }
  }

  private watch(dt: number, time: number, game: GameStatus | null, facts: CookoffFacts | null) {
    const won = game?.stage === 'won', hot = facts?.glares.some((g) => time >= g.hit && time < g.until);
    const wanted = !game ? 0.05 : won ? 1 : !facts || time < facts.began + OPENING.lid ? 0.35 : time < facts.cook ? 0.85 : hot ? 0.7 : game.part === 'rush' ? 0.8 : 0.35;
    this.mood += (wanted - this.mood) * Math.min(1, dt * 2);
    for (const s of this.stands) {
      this.audience.fill(s, game ? 1 : 0);
      this.audience.cheer(s, this.mood);
    }
    // At the end the whole place throws crumbs.
    if (won && Math.random() < dt * 9) { const p = polar(4 + Math.random() * 22, Math.random() * 6.3); this.crumbs.throw(p.x, 3, p.z, 5, 6, CRUMBS); }
  }
}

const M = new THREE.Matrix4(), GONE = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(KITCHEN.x, -20, KITCHEN.z);
