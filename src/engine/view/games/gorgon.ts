import * as THREE from 'three';
import { CHEF, createGorgon, SNAKE_POINTS, SNAKES, TAIL_POINTS } from '../../../models';
import { chefAt, floorAt, HALF, sweepAt, TAIL, THRONE, glareAt, type ChefPose, type CookoffFacts } from '../../games/cookoff/gaze';
import { sees } from '../../games/cookoff/kitchen';

/** Gorgon Ramsay himself: how he sways, points and hisses, how his tail follows him through the lanes, and his glare. */

const { sin, cos, min, max, PI } = Math;
const clamp = (v: number, lo = 0, hi = 1) => min(hi, max(lo, v));
const soft = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const turn = (a: number) => a - 2 * PI * Math.round(a / (2 * PI));

/** Rays of the glare, from one side to the other. */
const RAYS = 56;
/** Metres between two places that his tail remembers. */
const STEP = 0.16;

export class ChefView {
  readonly object = new THREE.Group();
  private clock = { uTime: { value: 0 }, uNight: { value: 0 } };
  private parts = createGorgon(this.clock);
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private eyes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private glow: THREE.Sprite;
  private fan = new Glare();
  private stone = { value: 0 };
  /** Where he has been, the latest first. */
  private trail: { x: number; z: number }[] = [];
  /** Metres that he has gone, for the waves in his tail. */
  private gone = 0;
  private yaw = 0;
  private hiss = 0;

  constructor() {
    const { body, head, arms, tail, snakes, whisk } = this.parts, [nx, ny, nz] = CHEF.neck, [sx, sy, sz] = CHEF.shoulder;
    arms.forEach((a, i) => { a.position.set(i ? sx : -sx, sy, sz); a.rotation.order = 'YXZ'; });
    this.head.position.set(nx, ny, nz);
    this.head.rotation.order = 'YXZ';
    this.eyes = [-1, 1].map((k) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(0.2, 0.155, 0.12), new THREE.MeshBasicMaterial({ color: '#d8ff5a', transparent: true, opacity: 0 }));
      m.position.set(k * CHEF.eye.x, CHEF.eye.y, CHEF.eye.z - 0.035);
      return m;
    });
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: blur(), color: '#b8ff3c', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    this.glow.position.set(0, CHEF.eye.y, CHEF.eye.z + 0.35);
    this.glow.scale.set(3.4, 2.2, 1);
    snakes.mesh.frustumCulled = tail.mesh.frustumCulled = false;
    this.head.add(head, snakes.mesh, ...this.eyes, this.glow);
    this.torso.add(body, ...arms, this.head);
    this.object.add(this.torso, tail.mesh, whisk, this.fan.mesh);
    // He can turn to stone himself.
    this.object.traverse((o) => { if (o instanceof THREE.Mesh && o !== this.fan.mesh && !this.eyes.includes(o)) petrify(o.material, this.stone); });
  }

  /** `facts` is null when nobody cooks. Then he is not to be seen. `risen` is 0 while he is still under his lid, and 1 when he is all there. */
  update(dt: number, time: number, facts: CookoffFacts | null, night: number, risen: number): ChefPose | null {
    const { torso, head } = this;
    this.object.visible = !!facts && risen > 0;
    if (!facts || !risen) { this.trail = []; return null; }
    const at = chefAt(facts, time), alive = 1 - at.stone, still = this.stone.value = at.stone;
    if (still < 0.5) this.clock.uTime.value += dt;
    const t = this.clock.uTime.value;
    this.clock.uNight.value = night;
    this.follow(at);
    this.hiss = mix(this.hiss, at.hiss, 1 - Math.exp(-dt * 9));
    this.yaw = at.yaw;
    const { hiss } = this, going = clamp(at.speed / 3.5), sway = sin(this.gone * 1.5);
    // He rises on his tail when he hisses, and leans into it.
    const up = hiss * 0.28 - (1 - soft(risen)) * 5.6 + sin(t * 1.6) * 0.03 * alive;
    torso.position.set(at.x + cos(at.yaw) * sway * 0.13 * going, at.y + up, at.z - sin(at.yaw) * sway * 0.13 * going);
    torso.rotation.set(0.05 + going * 0.09 + hiss * 0.1 + at.bow * 0.4, at.yaw, sway * 0.05 * going + sin(t * 1.1) * 0.015, 'YXZ');
    // He shouts at everybody on his way, and shakes while he glares.
    const talk = max(0, sin(t * 7.3) * sin(t * 2.1)) * (1 - hiss), shakes = at.burn * sin(time * 47) * 0.012;
    head.rotation.set(-0.04 - hiss * 0.05 + talk * 0.07 - torso.rotation.x * 0.8 + shakes, clamp(turn(at.look - at.yaw), -1.5, 1.5) + sin(t * 0.8) * 0.25 * (1 - hiss) * (1 - going * 0.5), sin(t * 1.7) * 0.05 * (1 - hiss) + shakes);
    head.position.y = CHEF.neck[1] + hiss * 0.12;
    this.wave(t, going, hiss, talk);
    this.tail(at, t, up);
    this.snakes(t, hiss);
    for (const eye of this.eyes) { eye.material.opacity = clamp(at.burn * 1.4 + hiss * 0.45); eye.scale.setScalar(1 + at.burn * 0.16); eye.visible = eye.material.opacity > 0.01; }
    this.glow.material.opacity = clamp(at.burn * 0.95 + hiss * 0.2);
    this.fan.update(time, facts, at);
    return at;
  }

  /** Remembers where he went. */
  private follow(at: ChefPose) {
    const { trail } = this, first = trail[0];
    if (!first || Math.hypot(first.x - at.x, first.z - at.z) > 6) {
      // Coiled up on the stage, or straight behind him.
      trail.length = 0;
      const coiled = Math.hypot(at.x - THRONE.x, at.z - THRONE.z) < 2;
      for (let s = 0; s < TAIL + 2; s += STEP) {
        if (coiled) { const a = at.yaw + PI + s * 0.62, r = 0.25 + 2.1 * soft(s / 3.2); trail.push({ x: at.x + sin(a) * r, z: at.z + cos(a) * r }); }
        else trail.push({ x: at.x - sin(at.yaw) * s, z: at.z - cos(at.yaw) * s });
      }
      return;
    }
    const d = Math.hypot(first.x - at.x, first.z - at.z);
    this.gone += d;
    if (d < STEP) return;
    const n = Math.floor(d / STEP);
    for (let i = 1; i <= n; i++) trail.unshift({ x: first.x + ((at.x - first.x) * i * STEP) / d, z: first.z + ((at.z - first.z) * i * STEP) / d });
    trail.length = min(trail.length, Math.ceil((TAIL + 3) / STEP));
  }

  private tail(at: ChefPose, t: number, up: number) {
    const { trail, parts: { tail, whisk } } = this;
    const lead = Math.hypot(trail[0].x - at.x, trail[0].z - at.z);
    /** Where he was so many metres ago. */
    const behind = (s: number, out: THREE.Vector3) => {
      const k = max(0, s - lead) / STEP, i = min(trail.length - 2, Math.floor(k)), a = trail[i], b = trail[i + 1], f = min(1, k - i);
      const back = s < lead ? s / (lead || 1) : 1;
      out.set(mix(at.x, mix(a.x, b.x, f), back), 0, mix(at.z, mix(a.z, b.z, f), back));
      return out;
    };
    for (let i = 0; i < TAIL_POINTS; i++) {
      const s = (i / (TAIL_POINTS - 1)) * TAIL, k = s / TAIL;
      behind(s, P); behind(s + 0.12, Q);
      D.subVectors(P, Q).setY(0);
      if (D.lengthSq() < 1e-8) D.set(sin(this.yaw), 0, cos(this.yaw));
      D.normalize();
      // It winds from side to side, more towards the tip.
      const wind = sin((s - this.gone) * 1.35 + sin(t * 0.7) * 0.3) * 0.42 * soft((s - 0.5) / 2.2) * (1 - k * 0.35);
      P.x += D.z * wind;
      P.z -= D.x * wind;
      const thick = k < 0.12 ? mix(0.7, 0.8, k / 0.12) : mix(0.8, 0.1, ((k - 0.12) / 0.88) ** 1.15);
      // The first piece comes down from the hips.
      const down = soft(s / 1.5), tip = soft((k - 0.86) / 0.14);
      P.y = mix(1.5 + up, floorAt(P.x, P.z) + thick * 0.62, down) + tip * (0.35 + 0.1 * sin(t * 9));
      if (i === 0) P.set(at.x, 1.7 + up + at.y, at.z);
      U.set(0, -1, 0).addScaledVector(D, s < 1.6 ? (1 - down) * 1.4 : 0);
      tail.set(0, i, P, thick, U);
      if (i === TAIL_POINTS - 2) Q2.copy(P);
    }
    tail.send();
    whisk.position.copy(P);
    whisk.lookAt(P2.copy(P).multiplyScalar(2).sub(Q2));
    whisk.rotateZ(sin(t * 23) * 0.3);
  }

  /** What grows on his head. They look about, and all of them turn to whoever he glares at. */
  private snakes(t: number, hiss: number) {
    const { snakes } = this.parts;
    for (let i = 0; i < SNAKES; i++) {
      // All round the head but not in his face.
      const side = i % 2 ? 1 : -1, n = Math.ceil(i / 2) / ((SNAKES - 1) / 2), a = side * (0.62 + n * (PI - 0.62)), low = (i * 7) % 3, own = i * 2.4;
      const long = (1.35 + ((i * 5) % 4) * 0.17) * (1 + hiss * 0.16), sa = sin(a), ca = cos(a);
      for (let j = 0; j < SNAKE_POINTS; j++) {
        const k = j / (SNAKE_POINTS - 1), w = k * long, wave = sin(k * 6.5 - t * (2.2 + hiss * 7) + own) * 0.17 * k, bob = cos(k * 5 - t * 1.7 + own * 1.3) * 0.13 * k;
        // At rest they hang down round his neck and lift their heads. In anger they stand up.
        const rest = 0.34 * k - 1.35 * k * k * (0.7 + low * 0.28) + 1.15 * max(0, k - 0.62) ** 1.4, angry = 0.95 * w - 0.12 * k * k, out = mix(w * (0.92 - k * 0.16), w * 0.62, hiss);
        P.set(sa * (0.66 + out) + ca * wave, 1.27 - low * 0.13 + mix(rest, angry, hiss) + bob * (1 - hiss * 0.4), ca * (0.62 + out) - 0.06 - sa * wave + hiss * k * k * 0.95);
        U.set(-sa * 0.4, -1, -ca * 0.4);
        snakes.set(i, j, P, (j === SNAKE_POINTS - 1 ? 0.092 : mix(0.118, 0.066, k)) * (1 + hiss * 0.05), U);
      }
    }
    snakes.send();
  }

  private wave(t: number, going: number, hiss: number, talk: number) {
    const [right, left] = this.parts.arms, swing = sin(this.gone * 1.5) * 0.28 * going;
    // The ladle is up on his way, and comes down to point at them.
    right.rotation.set(-0.35 + swing + talk * 0.5 - hiss * 1.15, 0.12, -0.16 - hiss * 0.3 + sin(t * 1.3) * 0.03);
    left.rotation.set(-0.1 - swing - talk * 0.55 - hiss * 0.25, -0.1 + hiss * 0.15, 0.2 + hiss * 0.42);
  }
}

const P = new THREE.Vector3(), Q = new THREE.Vector3(), Q2 = new THREE.Vector3(), P2 = new THREE.Vector3(), D = new THREE.Vector3(), U = new THREE.Vector3();

/** What he sees while his eyes burn: a fan of light, cut off by whatever is too tall to look over. */
class Glare {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private at = new Float32Array((RAYS + 1) * 4 * 3 * 3);
  private far = new Float32Array(RAYS + 1).fill(4);

  constructor() {
    // Three sheets of light from his eyes: along the floor, down to it, and out at the height of a head. Each ray has four points in each.
    const g = new THREE.BufferGeometry(), facts: number[] = [], index: number[] = [];
    for (let sheet = 0; sheet < 3; sheet++) for (let i = 0; i <= RAYS; i++) for (let j = 0; j < 4; j++) {
      facts.push(i / RAYS, j / 3, sheet);
      const q = (sheet * (RAYS + 1) + i) * 4 + j;
      if (i && j) index.push(q - 5, q - 4, q - 1, q - 1, q - 4, q);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('facts', new THREE.Float32BufferAttribute(facts, 3));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, burn: { value: 0 }, warn: { value: 0 } },
      vertexShader: 'attribute vec3 facts; varying vec3 at; void main() { at = facts; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `uniform float time, burn, warn; varying vec3 at;
        void main() {
          float edge = 1. - abs(at.x * 2. - 1.), side = smoothstep(0., .06, edge), rim = 1. - smoothstep(.02, .1, edge);
          float ribs = .72 + .28 * sin(at.x * 60. + sin(at.y * 9. - time * 13.) * 1.6), pulse = .8 + .2 * sin(at.y * 26. - time * 30.);
          float ground = 1. - step(.5, at.z);
          // On the floor it is a clear area with a bright edge. In the air it is only a haze.
          float lit = ground > .5 ? (.42 + .5 * rim + .25 * smoothstep(.9, 1., at.y)) * smoothstep(0., .12, at.y) : .2 * (1.15 - at.y * .75) * ribs * pulse;
          // Before it burns, only its outline shows where he is going to look.
          float early = ground * (rim * .6 + .16 * step(.5, fract(at.y * 7. - time * 2.4))) * smoothstep(0., .1, at.y);
          gl_FragColor = vec4(mix(vec3(.16, .95, .05), vec3(.75, 1., .2), ground < .5 ? .3 : rim * .7) * side * (lit * burn + early * warn * (1. - burn)), 1.);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  update(time: number, facts: CookoffFacts, at: ChefPose) {
    const { uniforms } = this.mesh.material, g = glareAt(facts, time), warn = g && time < g.hit ? soft((time - g.from) / 0.5) : 0;
    uniforms.time.value = time;
    uniforms.burn.value = at.burn;
    uniforms.warn.value = warn;
    this.mesh.visible = !!g && at.burn + warn > 0.01;
    if (!g || !this.mesh.visible) return;
    // While he only hisses, the outline takes in everything that he is going to sweep over.
    const by = turn(g.b - g.a), look = sweepAt(g, time), from = time < g.hit ? min(0, by) + g.a - HALF : look - HALF, wide = time < g.hit ? Math.abs(by) + 2 * HALF : 2 * HALF;
    const eye = { x: at.x + sin(at.look) * 0.85, z: at.z + cos(at.look) * 0.85 }, high = at.y + 4.6;
    for (let i = 0; i <= RAYS; i++) {
      const a = from + (i / RAYS) * wide, s = sin(a), c = cos(a);
      let far = facts.range, step = far / 2;
      const clear = (d: number) => sees(at, { x: at.x + s * d, z: at.z + c * d }, false);
      if (!clear(far)) { far = 0; for (let k = 0; k < 6; k++, step /= 2) if (clear(far + step)) far += step; far += 0.4; }
      this.far[i] = far;
      for (let j = 0; j < 4; j++) {
        const k = j / 3, d = max(0.4, far * k);
        this.put(0, i, j, at.x + s * max(1.2, far * k), 0.11, at.z + c * max(1.2, far * k));
        this.put(1, i, j, mix(eye.x, at.x + s * d, k), mix(high, 0.15, k), mix(eye.z, at.z + c * d, k));
        this.put(2, i, j, mix(eye.x, at.x + s * d, k), mix(high, 2.1, k), mix(eye.z, at.z + c * d, k));
      }
    }
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
  }
  private put(sheet: number, ray: number, j: number, x: number, y: number, z: number) {
    const o = ((sheet * (RAYS + 1) + ray) * 4 + j) * 3;
    this.at[o] = x; this.at[o + 1] = y; this.at[o + 2] = z;
  }
}

/** Lets a material turn into grey stone, whatever it is made of. */
function petrify(material: THREE.Material | THREE.Material[], stone: { value: number }) {
  for (const m of [material].flat()) {
    const { onBeforeCompile } = m, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, renderer) => {
      onBeforeCompile.call(m, sh, renderer);
      sh.uniforms.petrified = stone;
      sh.fragmentShader = `uniform float petrified;\n${sh.fragmentShader}`.replace('#include <dithering_fragment>', /* glsl */ `#include <dithering_fragment>
        { float light = dot(gl_FragColor.rgb, vec3(.3, .59, .11)); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.86, .87, .84) * (.16 + .8 * light), petrified); }`);
    };
    m.customProgramCacheKey = () => `${key}-stone`;
  }
}

function blur(): THREE.Texture {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2, v = max(0, 1 - d) ** 2.4;
    data.set([255, 255, 255, Math.round(v * 255)], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
