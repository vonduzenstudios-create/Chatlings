import * as THREE from 'three';
import type { Models } from '../../../shared';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { DAIS, deckAt, layoutOf, STAGE, TIMES, type ChairsFacts, type Layout } from '../../games/chairs/stage';
import type { Celebration } from '../celebration';
import type { GameView } from '.';
import { Props } from './chairsProps';

/**
 * The stage for musical chairs: a round floor that rolls out over the lawn and goes up on a mast, chairs that pop up and sink away,
 * trapdoors, and a giant gramophone. With the sound off, the music still shows: the floor swims with coloured
 * light, notes fly out of the horn and the record turns, and all of it stops dead at the same moment.
 */

/** How long the stage takes to come down again and roll itself up. */
const LEAVES = 6;
const MOST_HOLES = 700, HOLE = 0.62;
const BULBS = 72;
const NOTES = 48, NOTE_LIVES = 3.4, NOTE_EVERY = 0.13;
/** Chairs that are still free get a beam of light once there are no more than this many. */
const MOST_BEACONS = 10;
/** Beats per second, for the horn and the lights. */
const BEAT = 2.2;

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** Up a little too far, and back. */
const spring = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.cos(t * Math.PI * 2.4) * Math.exp(-5.5 * t));

interface Hole { x: number; z: number; open: number; on: boolean }

export class ChairsView implements GameView {
  readonly object = new THREE.Group();
  /** Everything that moves up and down with the stage. */
  private stage = new THREE.Group();
  private floor: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;
  private hull: THREE.Mesh<THREE.LatheGeometry, THREE.MeshStandardMaterial>;
  private ledge: THREE.Mesh;
  private bulbs: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private holes: THREE.InstancedMesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private rims: THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private marks: THREE.InstancedMesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private beacons: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private notes: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private props = new Props();
  private light = {
    time: { value: 0 }, music: { value: 0 }, flash: { value: 0 }, wave: { value: 99 }, alarm: { value: 0 }, radius: { value: 10 }, beat: { value: 0 },
  };
  private open = new Map<number, Hole>();
  private radius = 0;
  private mast: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  /** 0 is rolled up on the lawn, 1 in use. */
  private here = 0;
  private leaving = false;
  private facts: ChairsFacts | null = null;
  private record = 0;
  private heard = 0;
  private nextNote = 0;
  private noteAt = 0;
  private thrown = -1;

  constructor(_models: Models, private celebration: Celebration) {
    const { stage } = this;
    this.object.name = 'musical chairs';
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), floorMaterial(this.light));
    this.floor.receiveShadow = true;
    // A shallow bowl underneath, striped like a circus tent.
    const profile = [[1, 0], [1.012, -0.06], [1.012, -0.46], [0.985, -0.55], [0.8, -1.15], [0.45, -1.9], [0.12, -2.3], [0, -2.32]].map(([r, y]) => new THREE.Vector2(r, y));
    this.hull = new THREE.Mesh(new THREE.LatheGeometry(profile.reverse(), 96), hullMaterial(this.light));
    this.hull.castShadow = true;
    this.ledge = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.2, 0.5, 32).translate(0, -0.26, 0), new THREE.MeshStandardMaterial({ color: 0xb5523f, roughness: 0.8 }));
    this.ledge.castShadow = this.ledge.receiveShadow = true;
    // From the middle of the lawn to the underside of the stage. It grows as the stage goes up.
    this.mast = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.25, 1, 28).translate(0, 0.5, 0), mastMaterial());
    this.mast.castShadow = this.mast.receiveShadow = true;
    this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial(), BULBS);
    const flat = (inner: number, color: number, opacity = 1) => ({
      geometry: inner ? new THREE.RingGeometry(inner, 1, 28).rotateX(-Math.PI / 2) : new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
      material: new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    });
    const hole = flat(0, 0x0c0a14), rim = flat(0.86, 0xf2bd3e), mark = flat(0, 0xff3b2e, 0.55);
    this.holes = new THREE.InstancedMesh(hole.geometry as THREE.CircleGeometry, hole.material, MOST_HOLES);
    this.rims = new THREE.InstancedMesh(rim.geometry as THREE.RingGeometry, rim.material, MOST_HOLES);
    this.marks = new THREE.InstancedMesh(mark.geometry as THREE.CircleGeometry, mark.material, MOST_HOLES);
    this.marks.renderOrder = 1;
    this.beacons = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.34, 0.42, 1, 20, 1, true).translate(0, 0.5, 0), beaconMaterial(this.light.time), MOST_BEACONS);
    this.beacons.renderOrder = 2;
    this.notes = new THREE.Points(new THREE.BufferGeometry(), noteMaterial(this.light.time));
    for (const [name, size] of [['position', 3], ['velocity', 3], ['facts', 3]] as const) this.notes.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(NOTES * size), size));
    this.notes.geometry.getAttribute('facts').array.fill(-1e6);
    const view = new THREE.Vector4();
    this.notes.onBeforeRender = (renderer, _scene, camera) => {
      this.notes.material.uniforms.zoom.value = renderer.getCurrentViewport(view).w * camera.projectionMatrix.elements[5] * 0.5;
      this.notes.material.uniformsNeedUpdate = true;
    };
    for (const m of [this.bulbs, this.holes, this.rims, this.marks, this.beacons, this.notes]) m.frustumCulled = false;
    stage.add(this.floor, this.hull, this.ledge, this.bulbs, this.holes, this.rims, this.marks, this.beacons);
    this.object.add(stage, this.mast, this.props.object, this.notes);
  }

  update(dt: number, time: number, game: GameStatus | null, people: readonly Person[]) {
    const { light } = this;
    if (game && game.stage !== 'gathering') {
      if (this.leaving || this.here === 0) {
        this.leaving = false;
        this.open.clear();
      }
      this.here = 1;
      this.facts = game.facts as ChairsFacts | null;
    } else if (this.here > 0) {
      this.leaving = true;
      this.here = Math.max(0, this.here - dt / LEAVES);
    }
    this.object.visible = this.here > 0;
    if (!this.object.visible) return;

    const { facts } = this, part = game?.part ?? '', age = game ? time - game.partAt : 99;
    // Down for the most part of the way out, and then it rolls up.
    const low = deckAt('', 0) - STAGE.y, lift = this.leaving ? low * ease((1 - this.here) * 1.35) : deckAt(part, age) - STAGE.y;
    const goal = this.leaving || !facts ? DAIS + (this.facts!.radius[1] - DAIS) * ease(this.here * 4) : part === 'rise' ? DAIS + (facts.radius[1] - DAIS) * ease(age / TIMES.unrolls) : part === 'set' ? facts.radius[0] + (facts.radius[1] - facts.radius[0]) * ease((age - 1.1) / 1.7) : facts.radius[1];
    this.radius = !this.radius || this.leaving || part === 'rise' ? goal : this.radius + (goal - this.radius) * Math.min(1, dt * 8);
    const { radius: r } = this;
    this.stage.position.set(STAGE.x, STAGE.y + lift, STAGE.z);
    this.floor.scale.set(r, 1, r);
    this.hull.scale.set(r, 1, r);
    this.hull.rotation.y = time * 0.05;
    const thick = 0.7 + r * 0.045;
    this.mast.position.set(STAGE.x, 0, STAGE.z);
    this.mast.scale.set(thick, Math.max(0.01, STAGE.y + lift - 1.9), thick);
    this.mast.visible = STAGE.y + lift > 2.4;
    this.ledge.position.set(0, -0.02, -r - 1.7);

    // --- Music that can be seen
    const stuck = !!facts?.hiccup && time > facts.hiccup[0] && time < facts.hiccup[1];
    const sounds = part === 'music' && !stuck && !(facts?.stopsAt && time >= facts.stopsAt);
    // On at once and off at once.
    light.music.value = sounds ? Math.min(1, light.music.value + dt * 4) : 0;
    if (sounds) this.heard += dt;
    light.beat.value = this.heard;
    light.time.value = time;
    light.radius.value = r;
    light.wave.value = part === 'scramble' ? age : 99;
    light.flash.value = part === 'scramble' ? Math.max(0, 1 - age * 2.2) : 0;
    light.alarm.value = part === 'out' && facts && game!.stage === 'playing' ? Math.min(1, age * 3) * Math.max(0, Math.min(1, (TIMES.opens + 1.4 - age) * 2)) : 0;
    this.shineBulbs(r, time, sounds, part);
    this.setOut(r, lift, facts, part, age, sounds, dt);
    this.sing(time, r, lift, sounds);
    this.findHoles(dt, people, part, age, lift);
    this.lightChairs(people, facts, part, age);
    if (game?.stage === 'won' && facts && this.thrown !== facts.round) {
      this.thrown = facts.round;
      this.celebration.confetti({ x: STAGE.x, y: STAGE.y + 2, z: STAGE.z }, time, 7, 500, 9);
    } else if (!game || game.stage !== 'won') this.thrown = -1;
    this.props.update(time);
  }

  prepare(camera: THREE.PerspectiveCamera, pixels: number) { if (this.object.visible) this.props.prepare(camera, pixels); }

  // --- Things that stand on the stage ---------------------------------------

  /** Chairs and the gramophone. */
  private setOut(r: number, lift: number, facts: ChairsFacts | null, part: string, age: number, sounds: boolean, dt: number) {
    const { props } = this;
    const y = STAGE.y + lift;
    props.clear();
    const put = (l: Layout, up: (i: number, n: number) => number) => {
      const n = l.seats.length;
      l.seats.forEach((s, i) => {
        const h = up(i, n);
        if (h > -1.35) props.put(n === 1 ? 'throne' : 'chair', STAGE.x + s.x, y + h, STAGE.z + s.z, s.angle, 1, i * 5 + s.ring * 3 + n);
      });
    };
    if (facts?.round) {
      const { before } = facts;
      if (part === 'set') {
        if (before && age < 0.9) put(layoutOf(before.chairs, before.people), (i) => -1.6 * ease((age - (i % 5) * 0.04) / TIMES.sinks));
        // One after the other round the rings, like a row of dominoes the wrong way round.
        put(layoutOf(facts.chairs, facts.people), (i, n) => -1.6 + 1.6 * spring((age - TIMES.placed - (i / n) * (TIMES.popped - TIMES.placed)) / 0.55));
      } else put(layoutOf(facts.chairs, facts.people), () => 0);
    }
    if (sounds) this.record += dt * 4.6;
    const z = STAGE.z - r - 1.7, beat = sounds ? Math.max(0, Math.sin(this.heard * BEAT * Math.PI * 2)) : 0;
    props.put('box', STAGE.x, y, z, 0);
    props.put('record', STAGE.x, y + 1.34, z + 0.1, this.record);
    // Swells with every beat, and hangs its head when the music is over.
    props.put('horn', STAGE.x + 0.05, y + 1.28 - (sounds ? 0 : 0.05), z - 0.72, sounds ? Math.sin(this.heard * BEAT * Math.PI) * 0.1 : 0, 1.15 + beat * 0.09);
  }

  private at = new THREE.Matrix4();

  private place(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, size: number, tall = size) {
    this.at.makeScale(size, tall, size).setPosition(x, y, z);
    mesh.setMatrixAt(i, this.at);
  }

  private color = new THREE.Color();

  private shineBulbs(r: number, time: number, sounds: boolean, part: string) {
    const { bulbs, color } = this;
    const step = Math.floor(this.heard * BEAT * 2);
    for (let i = 0; i < BULBS; i++) {
      const a = (i / BULBS) * Math.PI * 2;
      this.place(bulbs, i, Math.sin(a) * r * 1.015, -0.24, Math.cos(a) * r * 1.015, Math.min(1.5, 0.75 + r / 24));
      const on = sounds ? (i + step) % 3 === 0 : part === 'scramble' ? Math.floor(time * 9) % 2 === 0 : part === 'out' ? true : i % 2 === Math.floor(time * 1.2) % 2;
      if (part === 'scramble' || part === 'out') color.set(on ? 0xff5a3c : 0x5c1c1c);
      else color.set(on ? (sounds ? [0xffd35c, 0x7be0ff, 0xff8fd0][(i + step) % 9 % 3] : 0xffe3a0) : 0x8a6a3a);
      bulbs.setColorAt(i, color);
    }
    bulbs.instanceMatrix.needsUpdate = bulbs.instanceColor!.needsUpdate = true;
  }

  // --- Trapdoors ------------------------------------------------------------

  /** A trapdoor opens for whoever is on their way through the floor, or about to be. */
  private findHoles(dt: number, people: readonly Person[], part: string, age: number, lift: number) {
    for (const h of this.open.values()) h.on = false;
    let marks = 0;
    if (lift > -0.5) for (const p of people) {
      if (!p.inEvent || !p.visible || p.y < STAGE.y - 3.4 || p.y > STAGE.y + 0.05) continue;
      const stands = p.y > STAGE.y - 0.02, x = p.x - STAGE.x, z = p.z - STAGE.z;
      if (Math.hypot(x, z) > this.radius) continue;
      const doomed = part === 'out' && stands && (p.pose === 'panic' || p.pose === 'sob');
      if (doomed && !p.speed && marks < MOST_HOLES) this.place(this.marks, marks++, x, 0.012, z, 0.72 + 0.1 * Math.sin(age * 16));
      if (stands ? !(doomed && p.speed) : p.y < STAGE.y - 2.6) continue;
      const h = this.open.get(p.id);
      if (h) Object.assign(h, { on: true, x: h.x, z: h.z });
      else if (this.open.size < MOST_HOLES) this.open.set(p.id, { x, z, open: 0, on: true });
    }
    let n = 0;
    for (const [id, h] of this.open) {
      h.open = Math.min(1, Math.max(0, h.open + (h.on ? dt * 7 : -dt * 4)));
      if (!h.open && !h.on) { this.open.delete(id); continue; }
      this.place(this.holes, n, h.x, 0.016, h.z, HOLE * ease(h.open));
      this.place(this.rims, n++, h.x, 0.02, h.z, HOLE * 1.14 * ease(h.open));
    }
    this.holes.count = this.rims.count = n;
    this.marks.count = marks;
    for (const m of [this.holes, this.rims, this.marks]) m.instanceMatrix.needsUpdate = true;
  }

  /** Lights up the last free chairs, so that everybody sees what the running is about. */
  private lightChairs(people: readonly Person[], facts: ChairsFacts | null, part: string, age: number) {
    let n = 0;
    if (facts && part === 'scramble' && facts.free <= MOST_BEACONS && age > 0.25) {
      const { seats } = layoutOf(facts.chairs, facts.people);
      const taken = seats.map(() => false);
      for (const p of people) {
        if (!p.inEvent || (p.pose !== 'sit' && p.pose !== 'plop')) continue;
        const x = p.x - STAGE.x, z = p.z - STAGE.z;
        const i = seats.findIndex((s) => Math.abs(s.x - x) < 0.4 && Math.abs(s.z - z) < 0.4);
        if (i >= 0) taken[i] = true;
      }
      seats.forEach((s, i) => { if (!taken[i] && n < MOST_BEACONS) this.place(this.beacons, n++, s.x, 0, s.z, seats.length === 1 ? 1.5 : 1, 5); });
      this.beacons.instanceMatrix.needsUpdate = true;
    }
    this.beacons.count = n;
  }

  // --- Notes ----------------------------------------------------------------

  /** Notes fly out of the horn. When the music stops they lose heart and drop. */
  private sing(time: number, r: number, lift: number, sounds: boolean) {
    const { geometry: g, material } = this.notes, { uniforms } = material;
    if (sounds) uniforms.stopped.value = 1e9;
    else if (uniforms.stopped.value > time) uniforms.stopped.value = time;
    this.notes.visible = time - uniforms.stopped.value < 2;
    if (!sounds || time < this.noteAt) return;
    this.noteAt = time + NOTE_EVERY;
    const i = this.nextNote;
    this.nextNote = (i + 1) % NOTES;
    const swing = Math.sin(time * 2.1) * 0.7 + (Math.random() - 0.5) * 0.9;
    g.getAttribute('position').setXYZ(i, STAGE.x, STAGE.y + lift + 3.5, STAGE.z - r - 0.7);
    g.getAttribute('velocity').setXYZ(i, swing * 2.2, 0.9 + Math.random() * 1.1, 2.6 + Math.random() * 1.6 + r * 0.16);
    g.getAttribute('facts').setXYZ(i, time, i % 2, Math.random());
    for (const name of ['position', 'velocity', 'facts']) g.getAttribute(name).needsUpdate = true;
  }
}

// --- Materials ----------------------------------------------------------------

type Light = Record<'time' | 'music' | 'flash' | 'wave' | 'alarm' | 'radius' | 'beat', { value: number }>;

/** Adds a few lines to three's standard material. `spot` is the place on the model, `radius` how large the stage is. */
function painted(light: Light, options: THREE.MeshStandardMaterialParameters, color: string, glow: string) {
  const m = new THREE.MeshStandardMaterial(options);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, light);
    sh.vertexShader = `varying vec3 spot;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nspot = position;');
    sh.fragmentShader = `varying vec3 spot;\nuniform float time, music, flash, wave, alarm, radius, beat;\n${sh.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`);
  };
  m.customProgramCacheKey = () => color + glow;
  return m;
}

const floorMaterial = (light: Light) => painted(light, { roughness: 0.55 }, /* glsl */ `
  vec2 at = spot.xz * radius;
  float d = length(at), turn = atan(at.x, at.y) / 6.2831853 + .5;
  {
    // Polished boards in wedges, with a brass line between them, and a red edge.
    float wedges = 24., w = fract(turn * wedges), odd = mod(floor(turn * wedges), 2.);
    vec3 board = mix(vec3(.80, .60, .36), vec3(.90, .76, .52), odd);
    float plank = fract(d * 1.6 + odd * .5);
    board *= .93 + .07 * step(.05, plank);
    float line = min(w, 1. - w) * d * 6.2831853 / wedges;
    board = mix(vec3(.62, .42, .16), board, smoothstep(.02, .045, line));
    float edge = radius - d;
    board = mix(vec3(.62, .13, .1), board, smoothstep(.42, .46, edge));
    board = mix(vec3(.93, .66, .2), board, smoothstep(.05, .08, abs(edge - .5)));
    diffuseColor.rgb = board;
  }`, /* glsl */ `
  {
    // Pools of coloured light that dance while the music plays.
    vec3 pools = vec3(0.);
    for (int i = 0; i < 6; i++) {
      float k = float(i), a = beat * (.55 + .13 * k) * (mod(k, 2.) < .5 ? 1. : -1.) + k * 1.05;
      vec2 c = vec2(sin(a), cos(a * 1.13)) * radius * (.3 + .1 * k);
      vec3 tint = .5 + .5 * cos(vec3(0., 2.1, 4.2) + k * 1.05 + beat * .5);
      pools += tint * exp(-dot(at - c, at - c) / (radius * radius * .055));
    }
    float pulse = .75 + .25 * sin(beat * 13.8);
    totalEmissiveRadiance += pools * music * pulse * .9;
    // A ring of light runs outwards at the moment that it stops.
    float ring = exp(-pow((d - wave * 26.) / 1.3, 2.));
    totalEmissiveRadiance += vec3(1., .95, .8) * (ring * .9 + flash * .5);
    totalEmissiveRadiance += vec3(.5, .03, .02) * alarm * (.55 + .45 * sin(time * 14.)) * .55;
  }`);

/** Striped like a barber's pole. */
function mastMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = `varying vec3 spot;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nspot = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = `varying vec3 spot;\n${sh.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      float turn = atan(spot.x - ${STAGE.x.toFixed(2)}, spot.z - ${STAGE.z.toFixed(2)}) / 6.2831853;
      diffuseColor.rgb = mix(vec3(.93, .86, .72), vec3(.72, .13, .11), step(.5, fract(turn * 3. + spot.y * .22)));`);
  };
  return m;
}

const hullMaterial = (light: Light) => painted(light, { roughness: 0.75, side: THREE.DoubleSide }, /* glsl */ `
  float side = atan(spot.x, spot.z) / 6.2831853 + .5;
  {
    float stripe = smoothstep(.47, .49, abs(fract(side * 32.) - .5) * 2. * .98);
    diffuseColor.rgb = mix(vec3(.93, .86, .72), vec3(.72, .13, .11), stripe);
    if (spot.y > -.5 && spot.y < -.02) diffuseColor.rgb = vec3(.45, .1, .1);
    if (abs(spot.y + .5) < .035) diffuseColor.rgb = vec3(.93, .66, .2);
  }`, /* glsl */ `
  // It holds itself up with a warm glow in the middle.
  totalEmissiveRadiance += vec3(1., .72, .35) * smoothstep(.55, 0., length(spot.xz)) * (.5 + .12 * sin(time * 1.7)) + diffuseColor.rgb * .12;`);

function beaconMaterial(time: { value: number }) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time },
    vertexShader: `varying float up; void main() { up = position.y; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float time; varying float up; void main() {
      gl_FragColor = vec4(vec3(1., .78, .25) * (1. - up) * (.5 + .2 * sin(time * 12. - up * 14.)), 1.); }`,
  });
}

function noteMaterial(time: { value: number }) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time, zoom: { value: 1 }, stopped: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float time, zoom, stopped; attribute vec3 velocity, facts; varying vec3 tint; varying float kind, fade, lean;
      void main() {
        float sung = min(time, stopped) - facts.x, after = max(0., time - stopped), k = (sung + after) / ${NOTE_LIVES.toFixed(1)};
        vec3 p = position + velocity * sung + vec3(sin(sung * 3. + facts.z * 6.) * .4, 0., 0.);
        p.y -= 7. * after * after;
        tint = .55 + .45 * cos(vec3(0., 2.1, 4.2) + facts.z * 6.2831);
        kind = facts.y; lean = after > 0. ? 1.2 * after : sin(sung * 4. + facts.z * 6.) * .25;
        fade = smoothstep(0., .15, sung) * (1. - smoothstep(.75, 1., k)) * (1. - smoothstep(.5, 1.1, after));
        vec4 seen = viewMatrix * vec4(p, 1.);
        gl_Position = facts.x < -1e5 || k > 1. || fade <= 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * seen;
        gl_PointSize = .95 * zoom / max(.1, -seen.z);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 tint; varying float kind, fade, lean;
      float head(vec2 p, vec2 c) { p -= c; p = mat2(.9, -.43, .43, .9) * p; return length(p / vec2(.15, .105)) - 1.; }
      float bar(vec2 p, vec2 lo, vec2 hi) { vec2 q = max(lo - p, p - hi); return max(q.x, q.y) * 12.; }
      void main() {
        vec2 p = vec2(gl_PointCoord.x - .5, .5 - gl_PointCoord.y);
        p = mat2(cos(lean), -sin(lean), sin(lean), cos(lean)) * p;
        float d;
        if (kind > .5) {
          // Two quavers with a beam.
          d = min(head(p, vec2(-.2, -.24)), head(p, vec2(.16, -.18)));
          d = min(d, min(bar(p, vec2(-.1, -.24), vec2(-.055, .26)), bar(p, vec2(.26, -.18), vec2(.305, .32))));
          d = min(d, bar(p - vec2(0., (p.x + .1) * .16), vec2(-.1, .16), vec2(.305, .27)));
        } else {
          d = min(head(p, vec2(-.08, -.24)), bar(p, vec2(.02, -.24), vec2(.065, .3)));
          d = min(d, bar(p + vec2(0., (p.x - .02) * 1.1), vec2(.02, .16), vec2(.24, .29)));
        }
        if (d > .45) discard;
        gl_FragColor = vec4(mix(tint, vec3(.08, .06, .12), smoothstep(.0, .12, d)), fade);
        #include <colorspace_fragment>
      }`,
  });
}
