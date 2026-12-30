import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { load } from './load';
import { SKIN_COLORS, HAIR_COLORS } from '../models/people/looks';
import { HAT_LIST } from './hats';
import { Better, crowd, HEADS, looks, standsAt, Today, type Who } from './town-side';
import RESULTS from './results.json';

/** The page that shows today's models and better ones side by side. Not part of the game. */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const box = $('view'), handle = $('split'), bar = $('bar');
type Shot = { name: string; at: [number, number, number]; far: number; turn: number; tilt: number; fov: number };
const SHOTS: Record<string, Shot> = {
  all: { name: 'All eight heads', at: [0, 1.12, 2], far: 11, turn: 0.1, tilt: 0.03, fov: 17.6 },
  one: { name: 'One head', at: [0, 1.42, 2], far: 2.7, turn: 0.32, tilt: 0.03, fov: 26 },
  house: { name: 'House', at: [-3.5, 2.7, -6.5], far: 15, turn: 0.42, tilt: 0.1, fov: 34 },
  square: { name: 'Square', at: [1.6, 1.15, -0.4], far: 9.5, turn: -0.3, tilt: 0.14, fov: 38 },
  stream: { name: 'Usual stream shot', at: [0, 1.25, 1.6], far: 8, turn: 0.32, tilt: 0.16, fov: 46 },
  wide: { name: 'Wide shot', at: [0, 0.5, -4], far: 44, turn: 0.35, tilt: 0.5, fov: 42 },
};
const state = { shot: 'all', head: 0, hat: 0, light: 'better', time: 'day', busy: 'few', split: 0 };
const orbit = { ...SHOTS.all, at: new THREE.Vector3(...SHOTS.all.at) };

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.localClippingEnabled = true;
renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 900);
let today: Today, better: Better, width = 0, height = 0, time = 0;

// ---- better light: shade where things meet, and a soft glow round what is bright ----------------
const VERTEX = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DEPTH = /* glsl */ `
  uniform sampler2D tDepth; uniform float near, far; varying vec2 u;
  float away(vec2 p) { float d = texture2D(tDepth, p).x; return near * far / (far - d * (far - near)); }`;
/** How much is close above each point, from the depths alone. At half size. */
const corners = new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null }, near: { value: 0.1 }, far: { value: 900 }, lens: { value: new THREE.Vector2() }, texel: { value: new THREE.Vector2() } },
  depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VERTEX,
  fragmentShader: `${DEPTH}
  uniform vec2 lens, texel;
  vec3 spot(vec2 p) { float z = away(p); return vec3((p * 2. - 1.) * lens * z, -z); }
  void main() {
    vec3 p = spot(u);
    // Too small to see any further away.
    float gone = smoothstep(18., 38., -p.z);
    if (gone >= 1.) { gl_FragColor = vec4(1.); return; }
    // The way the surface faces, from whichever neighbour is on the same thing.
    vec3 l = p - spot(u - vec2(texel.x, 0.)), r = spot(u + vec2(texel.x, 0.)) - p, d = p - spot(u - vec2(0., texel.y)), t = spot(u + vec2(0., texel.y)) - p;
    vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(t.z) ? d : t));
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, dark = 0.;
    const float REACH = .45;
    vec2 size = min(vec2(.12), REACH / lens / 2. / -p.z);
    for (int i = 0; i < 14; i++) {
      float k = (float(i) + .5) / 14., a = turn + float(i) * 2.39996;
      vec3 v = spot(u + vec2(cos(a), sin(a)) * size * k) - p;
      float q = length(v);
      dark += max(0., dot(v, n) / (q + .001) - .1) * smoothstep(REACH * 1.3, REACH * .3, q);
    }
    gl_FragColor = vec4(vec3(clamp(1. - dark / 14. * 1.9 * (1. - gone), 0., 1.)), 1.);
  }`,
});
/** Puts that shade on the picture, smoothed over four by four points of the same thing. */
const shaded = new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null }, near: { value: 0.1 }, far: { value: 900 }, picture: { value: null }, dark: { value: null }, texel: { value: new THREE.Vector2() } },
  depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VERTEX,
  fragmentShader: `${DEPTH}
  uniform sampler2D picture, dark; uniform vec2 texel;
  void main() {
    float z = away(u), sum = 0., n = 0.;
    for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) {
      vec2 p = u + (vec2(x, y) - 1.5) * texel;
      float w = .001 + step(abs(away(p) - z), .03 * z);
      sum += texture2D(dark, p).x * w; n += w;
    }
    vec4 c = texture2D(picture, u);
    float k = sum / n;
    gl_FragColor = vec4(c.rgb * mix(vec3(k), pow(vec3(k), vec3(.8, 1., 1.1)), .6), 1.);
  }`,
});
const quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(2, 2), corners), flat = new THREE.Scene().add(quad), eye = new THREE.Camera();
quad.frustumCulled = false;
function pass(m: THREE.Material, to: THREE.WebGLRenderTarget) {
  quad.material = m;
  renderer.setRenderTarget(to);
  renderer.render(flat, eye);
}

let post: { composer: EffectComposer; target: THREE.WebGLRenderTarget; dark: THREE.WebGLRenderTarget } | null = null;
function lens() {
  const w = Math.round(width * renderer.getPixelRatio()), h = Math.round(height * renderer.getPixelRatio());
  if (post && post.target.width === w && post.target.height === h) return post;
  if (post) { post.composer.renderTarget1.dispose(); post.composer.renderTarget2.dispose(); post.composer.passes.forEach((p) => p.dispose()); post.target.dispose(); post.dark.dispose(); }
  const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), dark = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { depthBuffer: false });
  target.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.1, 0.4, 1));
  composer.addPass(new OutputPass());
  return (post = { composer, target, dark });
}
function effects() {
  const p = lens(), w = p.target.width, h = p.target.height;
  for (const m of [corners, shaded]) Object.assign(m.uniforms.near, { value: camera.near }), Object.assign(m.uniforms.far, { value: camera.far }), (m.uniforms.tDepth.value = p.target.depthTexture);
  corners.uniforms.lens.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
  corners.uniforms.texel.value.set(1 / w, 1 / h);
  shaded.uniforms.texel.value.set(2 / w, 2 / h);
  shaded.uniforms.picture.value = p.target.texture; shaded.uniforms.dark.value = p.dark.texture;
  pass(corners, p.dark);
  pass(shaded, p.composer.readBuffer);
  renderer.setRenderTarget(null);
  p.composer.render();
}

function resize(w = box.clientWidth, h = box.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2)) {
  if (w === width && h === height && renderer.getPixelRatio() === ratio) return;
  width = w; height = h;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
}
function aim() {
  const { at, far, turn, tilt, fov } = orbit;
  camera.aspect = width / height;
  // On a narrow screen the same width still has to fit in each half.
  camera.fov = camera.aspect < 1.5 ? Math.min(75, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * (1.5 / camera.aspect)) * 180) / Math.PI) : fov;
  camera.position.set(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)).multiplyScalar(far).add(at);
  camera.position.y = Math.max(0.12, camera.position.y);
  camera.near = Math.max(0.05, far * 0.02);
  camera.lookAt(at);
  camera.updateProjectionMatrix();
}
const hour = () => (state.time === 'day' ? 10.2 : 21.5);

type Which = 'today' | 'better';
/** Draws one of the two, between two edges of the picture. */
function draw(which: Which, from: number, to: number) {
  if (to - from < 1) return 0;
  const side = which === 'today' ? today : better, before = renderer.info.render.triangles;
  side.light(hour(), time, camera);
  if (side === better) better.shine(renderer, state.time === 'day' ? 1 : 2, orbit.at, orbit.far * 1.6);
  side.prepare(camera, height * renderer.getPixelRatio());
  renderer.setScissorTest(true);
  renderer.setScissor(from, 0, to - from, height);
  if (side === better && better.better) {
    const p = lens();
    renderer.setRenderTarget(p.target);
    renderer.clear();
    renderer.render(better.scene, camera);
    effects();
  } else renderer.render(side.scene, camera);
  return renderer.info.render.triangles - before;
}
let last = 0, busy = false, shown = true;
const counts = { today: 0, better: 0 };
function frame(now: number) {
  requestAnimationFrame(frame);
  if (busy || !shown || document.hidden) { last = now; return; }
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  resize();
  step(still.matches ? 0 : dt);
}
const still = matchMedia('(prefers-reduced-motion: reduce)');
function step(dt: number) {
  time += dt;
  aim();
  today.move(time, dt); better.move(time, dt);
  renderer.info.reset();
  const x = Math.round(width * state.split);
  counts.today = draw('today', 0, x);
  counts.better = draw('better', x, width);
  handle.style.left = `${state.split * 100}%`;
  $('left').hidden = state.split < 0.08;
  $('right').hidden = state.split > 0.92;
}

// ---- how long it takes ---------------------------------------------------------------------------
const gl = renderer.getContext() as WebGL2RenderingContext, clock = gl.getExtension('EXT_disjoint_timer_query_webgl2');
const wait = () => new Promise<void>((done) => { let over = false; const go = () => { if (!over) { over = true; done(); } }; requestAnimationFrame(go); setTimeout(go, 60); });
const middle = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
interface Timing { card: number | null; whole: number; triangles: number }
/** Draws each way in turn, so that whatever else the computer is doing slows all of them alike. */
async function measure(ways: { which: Which; light: boolean }[], rounds = 24): Promise<Timing[]> {
  busy = true;
  const was = { w: width, h: height, r: renderer.getPixelRatio(), better: better.better }, pixel = new Uint8Array(4);
  const card: number[][] = ways.map(() => []), whole: number[][] = ways.map(() => []), triangles = ways.map(() => 0);
  resize(1920, 1080, 1);
  aim();
  try {
    for (let r = -3; r < rounds; r++) for (let i = 0; i < ways.length; i++) {
      better.better = ways[i].light;
      renderer.info.reset();
      const start = performance.now(), q = clock ? gl.createQuery() : null;
      if (q) gl.beginQuery(clock.TIME_ELAPSED_EXT, q);
      triangles[i] = draw(ways[i].which, 0, 1920);
      if (q) gl.endQuery(clock.TIME_ELAPSED_EXT);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const spent = performance.now() - start;
      if (r >= 0) whole[i].push(spent);
      if (q) {
        for (let k = 0; k < 20 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await wait();
        const ms = Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6;
        if (r >= 0 && ms > 0 && !gl.getParameter(clock.GPU_DISJOINT_EXT)) card[i].push(ms);
        gl.deleteQuery(q);
      } else await wait();
    }
  } finally {
    better.better = was.better;
    resize(was.w, was.h, was.r);
    busy = false;
  }
  return ways.map((_, i) => ({ card: card[i].length > rounds / 3 ? middle(card[i]) : null, whole: middle(whole[i]), triangles: triangles[i] }));
}
const WAYS = [{ which: 'today' as const, light: false }, { which: 'better' as const, light: false }, { which: 'better' as const, light: true }];
export interface Row { name: string; note: string; ms: number[]; triangles: number[] }
async function all(say: (s: string) => void, rounds?: number) {
  const was = { ...state }, keep = { ...orbit, at: orbit.at.clone() }, rows: Row[] = [];
  let card = true;
  for (const [shot, crowded, name, note] of [['stream', 'few', 'Usual stream shot', '13 people, 5 houses, one stall'], ['wide', 'many', 'Wide shot of a full town', `${PEOPLE + 13} people, 33 houses`], ['stream', 'many', 'Packed square, close', `The usual stream shot with ${PEOPLE + 13} people on the square`]] as const) {
    say(`Timing: ${name.toLowerCase()}`);
    set('busy', crowded); go(shot, true);
    step(0.01);
    const t = await measure(WAYS, rounds);
    card &&= t.every((e) => e.card !== null);
    rows.push({ name, note, ms: t.map((e) => e.card ?? e.whole), triangles: t.map((e) => e.triangles) });
  }
  set('busy', was.busy); state.shot = was.shot; Object.assign(orbit, keep); buttons();
  return { rows, card };
}
const PEOPLE = 200;
function table(rows: Row[]) {
  const most = Math.max(...rows.flatMap((r) => r.ms));
  $('cost').replaceChildren(...rows.map((r) => {
    const row = document.createElement('div'), left = document.createElement('div'), right = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span');
    row.className = 'row'; b.textContent = r.name; s.textContent = r.note; left.append(b, s);
    ['Today', 'Better models', 'Better models and light'].forEach((n, i) => {
      const line = document.createElement('div'), fill = document.createElement('i'), text = document.createElement('div');
      line.className = i ? 'bar n' : 'bar'; fill.style.width = `calc((100% - 5em) * ${(r.ms[i] / most).toFixed(4)})`;
      text.textContent = `${r.ms[i].toFixed(1)} ms`;
      const label = document.createElement('span'); label.textContent = `${n}, ${(r.triangles[i] / 1e6).toFixed(1)} million triangles`;
      line.append(fill, text); right.append(label, line);
    });
    row.append(left, right);
    return row;
  }));
}

// ---- controls ------------------------------------------------------------------------------------
let who: Who[] = [];
function set(key: 'light' | 'time' | 'busy', value: string) {
  if (state[key] === value) return;
  Object.assign(state, { [key]: value });
  if (key === 'light') better.better = value === 'better';
  if (key === 'busy') { who = crowd(value === 'many' ? PEOPLE : 0); today.people(who); better.people(who); today.district(value === 'many'); better.district(value === 'many'); hats(); }
  buttons();
}
const HATS = [{ id: null, name: 'No hat' }, ...HAT_LIST];
function hats() { const { id } = HATS[state.hat]; today.hat(id); better.hat(id); }
/** The next head or hat, round and round. */
function turn(what: 'head' | 'hat', by: number) {
  const n = what === 'head' ? HEADS.length : HATS.length;
  state[what] = (state[what] + by + n) % n;
  if (what === 'hat') { hats(); buttons(); } else go('one');
}
let glide = 0;
function go(name: string, now = false) {
  const to = name === 'one' ? { ...SHOTS.one, at: [standsAt(state.head), ...SHOTS.one.at.slice(1)] as [number, number, number] } : SHOTS[name], from = { ...orbit, at: orbit.at.clone() }, start = performance.now(), mine = ++glide;
  // Heads are for looking at first; everything else starts as a comparison.
  const heads = name === 'one' || name === 'all';
  if (heads !== (state.shot === 'one' || state.shot === 'all')) state.split = heads ? 0 : 0.5;
  state.shot = name;
  const put = (k: number) => { const e = k * k * (3 - 2 * k); orbit.at.copy(from.at).lerp(new THREE.Vector3(...to.at), e); for (const p of ['far', 'turn', 'tilt', 'fov'] as const) orbit[p] = from[p] + (to[p] - from[p]) * e; };
  const run = () => { if (mine !== glide) return; const k = now || still.matches ? 1 : Math.min(1, (performance.now() - start) / 900); put(k); if (k < 1) requestAnimationFrame(run); };
  run();
  buttons();
}
function buttons() {
  const group = (title: string, list: [string, string][], on: string, pick: (v: string) => void) => {
    const f = document.createElement('fieldset'), l = document.createElement('legend');
    l.textContent = title; f.append(l);
    for (const [v, text] of list) { const b = document.createElement('button'); b.id = `${title}-${v}`; b.type = 'button'; b.textContent = text; b.setAttribute('aria-pressed', String(v === on)); b.addEventListener('click', () => { pick(v); $(`${title}-${v}`).focus(); }); f.append(b); }
    return f;
  };
  const again = (id: string, fn: () => void) => () => { fn(); document.getElementById(id)?.focus({ preventScroll: true }); };
  const scroller = (title: string, name: string, count: string, pick: (by: number) => void) => {
    const f = document.createElement('fieldset'), l = document.createElement('legend'), t = document.createElement('output'), c = document.createElement('small');
    l.textContent = title; t.textContent = name; c.textContent = count; t.append(c); f.className = 'scroll';
    const [back, on] = ([[-1, '\u2039', 'Previous'], [1, '\u203a', 'Next']] as const).map(([by, sign, word]) => { const b = document.createElement('button'); b.type = 'button'; b.id = `${title}${by}`; b.textContent = sign; b.setAttribute('aria-label', `${word} ${title.toLowerCase()}`); b.addEventListener('click', again(b.id, () => pick(by))); return b; });
    f.append(l, back, t, on);
    return f;
  };
  const colours = (title: string, list: readonly string[], key: 'skin' | 'hairColor') => {
    const f = document.createElement('fieldset'), l = document.createElement('legend');
    l.textContent = title; f.append(l);
    list.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.id = `${key}${i}`; b.className = 'dot'; b.style.setProperty('--c', c); b.setAttribute('aria-label', `${title} colour ${i + 1}`); b.setAttribute('aria-pressed', String(looks[state.head][key] === c)); b.addEventListener('click', again(b.id, () => { looks[state.head][key] = c; hats(); buttons(); })); f.append(b); });
    return f;
  };
  bar.replaceChildren(
    group('Look at', Object.entries(SHOTS).map(([k, s]) => [k, s.name]), state.shot, (v) => go(v)),
    scroller('Head', HEADS[state.head].name, `${state.head + 1} of ${HEADS.length}`, (by) => turn('head', by)),
    scroller('Hat', HATS[state.hat].name, state.hat ? `${state.hat} of ${HATS.length - 1}` : '', (by) => turn('hat', by)),
    ...(state.shot === 'one' ? [colours('Skin', SKIN_COLORS, 'skin'), colours('Hair', HAIR_COLORS, 'hairColor')] : []),
    group('Light on the right', [['today', 'As today'], ['better', 'Better']], state.light, (v) => set('light', v)),
    group('Time', [['day', 'Day'], ['night', 'Night']], state.time, (v) => set('time', v)),
    group('Town', [['few', 'Quiet'], ['many', 'Full']], state.busy, (v) => set('busy', v)),
  );
}
const fingers = new Map<number, { x: number; y: number }>();
let sliding = -1;
handle.addEventListener('pointerdown', (e) => { sliding = e.pointerId; handle.setPointerCapture(e.pointerId); e.stopPropagation(); });
handle.addEventListener('pointermove', (e) => { if (sliding !== e.pointerId) return; const r = box.getBoundingClientRect(); state.split = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); });
for (const n of ['pointerup', 'pointercancel']) handle.addEventListener(n, () => { sliding = -1; });
handle.addEventListener('keydown', (e) => { const d = e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowRight' ? 0.05 : 0; if (d) { state.split = Math.min(1, Math.max(0, state.split + d)); e.preventDefault(); } });
box.addEventListener('pointerdown', (e) => { if (e.target === handle) return; glide++; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); box.setPointerCapture(e.pointerId); });
box.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  const others = [...fingers].filter(([i]) => i !== e.pointerId).map(([, p]) => p);
  if (others.length) zoom(Math.hypot(f.x - others[0].x, f.y - others[0].y) / Math.max(20, Math.hypot(e.clientX - others[0].x, e.clientY - others[0].y)));
  else { orbit.turn -= ((e.clientX - f.x) / box.clientWidth) * 3.4; orbit.tilt = Math.min(1.45, Math.max(-0.1, orbit.tilt + ((e.clientY - f.y) / box.clientHeight) * 1.6)); }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, (e) => fingers.delete((e as PointerEvent).pointerId));
const zoom = (k: number) => { orbit.far = Math.min(90, Math.max(1, orbit.far * k)); };
box.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); glide++; zoom(Math.exp(e.deltaY * 0.002)); }, { passive: false });
new IntersectionObserver((l) => { shown = l[l.length - 1].isIntersecting; }).observe(box);
$('go').addEventListener('click', async () => {
  const b = $<HTMLButtonElement>('go'), now = $('now');
  b.disabled = true;
  try { const { rows, card } = await all((s) => { now.textContent = `${s}…`; }); table(rows); now.textContent = card ? 'These are now the times on this computer.' : 'These are now the times on this computer, measured roughly: this browser keeps the graphics card\u2019s own clock to itself.'; }
  catch (e) { now.textContent = `It stopped: ${e instanceof Error ? e.message : e}`; }
  b.disabled = false;
});

setTimeout(async () => {
  try {
    await load();
    today = new Today(); better = new Better();
    who = crowd(0); today.people(who); better.people(who);
    box.prepend(renderer.domElement);
    buttons();
    if ((RESULTS as Row[]).length) table(RESULTS as Row[]);
    resize(); step(0.01);
    $('wait').remove();
    requestAnimationFrame(frame);
    Object.assign(window, { compare: { state, orbit, go, set, step, all, measure, resize, counts, renderer, hats, turn, HATS, looks, hold: (b: boolean) => { busy = b; } } });
  } catch (e) { $('wait').textContent = `This browser can\u2019t show it: ${e instanceof Error ? e.message : e}`; throw e; }
}, 30);
