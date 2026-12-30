import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ITEMS, noGear, SLOTS, SLUNG, type Gear, type ItemId } from '../shared';
import { BeastPose, BEAST_BONES, solve } from './beast/rig';
import { poseOf } from './beast/clips';
import { BEAST, MODELS, type BeastClip, type ModelId } from './catalogue';
import { createFigure, createItem } from './figure';
import { Glow } from './kit/paint';
import { View } from './kit/batch';
import { rng } from './kit/rng';
import { Sculpt, type Lod } from './kit/sculpt';
import { garment } from './fine/cloth';
import { read, write } from './fine/file';
import { fetchPeople, fitOf, readFrom, shape } from './fine/shelf';
import { MOODS } from './people/body';
import { PeopleCrowd } from './people/crowd';
import { CUTS, cutFor, seat } from './people/fit';
import { CLIPS, type AnyClip } from './people/clips';
import { motion } from './people/motion';
import { B, BONES, Pose, Solver } from './people/rig';
import { headLike, HEADS, withFeatures } from './people/looks';
import { PUT_AWAY, SHAPES } from './people/wardrobe';
import { FIGHTING, type FightClip } from './people/fighting';
import { MOVES, type Move, type MoveId } from '../engine/fight/moves';
import { PLANS } from '../engine/sim/projects';
import { SITES, towerFloor } from '../engine/sim/sites';
import { buildModel, WorldField } from './world/field';
import { Growing } from './world/growing';
import { RECIPES } from './world/registry';

const someone = withFeatures({ skin: '#c68642', head: 'bob', hairColor: '#4a2f1d', topColor: '#d9483b', legsColor: '#3a4a63' });
readFrom(async (name) => gunzipSync(readFileSync(new URL(`./fine/baked/${name}.bin`, import.meta.url))));
await fetchPeople();

const items = Object.entries(ITEMS) as [ItemId, (typeof ITEMS)[ItemId]][];
const triangles = (g: THREE.BufferGeometry) => g.index!.count / 3;
const sound = (g: THREE.BufferGeometry) => g.getAttribute('position').array.every(Number.isFinite) && g.getAttribute('normal').array.every(Number.isFinite);

describe('loot', () => {
  it('has a model for every item', () => {
    expect(items.filter(([id, i]) => !SHAPES[i.slot][id]).map(([id]) => id)).toEqual([]);
  });
  it('has an item for every model', () => {
    expect(Object.values(SHAPES).flatMap((s) => Object.keys(s)).filter((id) => !(id in ITEMS))).toEqual([]);
  });
  it('never has too many triangles for a town full of them', () => {
    for (const id of Object.keys(RECIPES) as ModelId[]) {
      expect(buildModel(id, 0, 0).index!.count / 3, id).toBeLessThan(130_000);
      expect(buildModel(id, 0, 1).index!.count / 3, id).toBeLessThan(25_000);
    }
  }, 60_000);

  it('has the same windows lit from near and far', () => {
    for (const id of ['house_1', 'house_2', 'townhouse_1', 'tavern', 'town_hall'] as const) {
      const [near, street, far] = ([0, 1, 2] as const).map((lod) => {
        const mat = buildModel(id, 0, lod).getAttribute('aMat'), seen = new Set<number>();
        for (let i = 0; i < mat.count; i++) if (mat.getY(i) === Glow.window) seen.add(mat.getZ(i));
        // 0 is a pane in a door that is made before the first window.
        return [...seen].filter((n) => n).sort((a, b) => a - b);
      });
      expect(street, id).toEqual(near);
      expect(far.every((n) => near.includes(n)), id).toBe(true);
    }
  });

  it('gets simpler with distance', () => {
    for (const [id, i] of items) {
      const [close, street, far] = ([0, 1, 2] as Lod[]).map((lod) => garment(id, SHAPES[i.slot][id]!, lod, i.slot));
      expect(sound(close) && sound(street) && sound(far), id).toBe(true);
      expect(triangles(street), id).toBeLessThan(triangles(close));
      expect(triangles(street), id).toBeLessThan(2600);
      expect(triangles(far), id).toBeLessThan(720);
    }
  });
  it('has every weapon that can be worn on the hip or the back', () => {
    expect(Object.keys(PUT_AWAY).sort()).toEqual(Object.keys(SLUNG).sort());
    for (const [id, build] of Object.entries(PUT_AWAY)) {
      const [close, street, far] = ([0, 1, 2] as Lod[]).map((lod) => garment(`slung_${id}`, build, lod));
      expect(sound(close) && sound(street) && sound(far), id).toBe(true);
      expect(triangles(far), id).toBeLessThan(900);
      // Clear of the ground.
      expect(close.boundingBox!.min.y, id).toBeGreaterThan(0);
    }
    const crowd = new PeopleCrowd(), i = crowd.add({ appearance: someone, gear: noGear(), slung: 'katana' });
    const shown = () => { crowd.update(0.016); crowd.prepare(); return crowd.object.children.filter((c) => c.visible && /_0_seen$/.test(c.name)).map((c) => c.name); };
    expect(shown()).toContain('slung_katana_0_seen');
    crowd.setLook(i, { appearance: someone, gear: noGear(), tool: 'medic-bag', slung: 'katana' });
    expect(shown()).not.toContain('slung_katana_0_seen');
  });
  it('can stand by itself for a picture', () => {
    for (const [id, i] of items) {
      const size = new THREE.Box3().setFromObject(createItem(i.slot, id, someone)!).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.y, size.z), id).toBeGreaterThan(0.1);
      expect(Math.max(size.x, size.y, size.z), id).toBeLessThan(2.8);
    }
  });
});

describe('town', () => {
  it('matches the sizes in the catalogue', () => {
    for (const [id, m] of Object.entries(MODELS)) {
      const { build, variants = 1 } = RECIPES[id as ModelId];
      for (let v = 0; v < variants; v++) {
        const s = new Sculpt(0);
        build(s, v);
        const g = s.build(), box = g.boundingBox!;
        expect(sound(g), id).toBe(true);
        // Steps, awnings and leaves may stick out a little.
        expect(box.max.y, `${id} height`).toBeLessThan(m.h * 1.1 + 0.3);
        expect(box.max.x - box.min.x, `${id} width`).toBeLessThan(m.w * 1.15 + 0.4);
        expect(box.max.z - box.min.z, `${id} depth`).toBeLessThan(m.d * 1.15 + 1.4);
      }
    }
  });
});

describe('people', () => {
  it('has sound animations', () => {
    expect((motion().texture.image.data as Float32Array).every(Number.isFinite)).toBe(true);
  });
  describe('street fights', () => {
    const pose = new Pose(), solver = new Solver();
    /** Where every joint is at a moment of a clip. */
    const joints = (clip: AnyClip, u: number) => {
      CLIPS[clip].pose(pose.reset(), u, u * CLIPS[clip].seconds);
      solver.solve(pose, new Float32Array(BONES * 12), 0);
      return solver.pos.map((p) => p.clone());
    };
    const furthest = (a: THREE.Vector3[], b: THREE.Vector3[]) => Math.max(...a.map((p, i) => (i === B.root ? 0 : p.distanceTo(b[i]))));

    it('lies still between falling and getting up', () => {
      expect(furthest(joints('knocked-down', 1), joints('out-cold', 0))).toBeLessThan(0.02);
      expect(furthest(joints('out-cold', 0), joints('get-up', 0))).toBeLessThan(0.02);
    });
    it('gets up on the spot', () => {
      const end = joints('get-up', 1);
      for (const [foot, x] of [[B.footL, 0.12], [B.footR, -0.12]]) expect(end[foot].distanceTo(new THREE.Vector3(x, 0.1, 0))).toBeLessThan(0.03);
    });
    it('ends where the next clip begins', () => {
      expect(furthest(joints('plop', 1), joints('sit', 0))).toBeLessThan(0.03);
      expect(furthest(joints('leap', 1), joints('crouch', 0))).toBeLessThan(0.1);
      expect(furthest(joints('cling', 0), joints('haul-out', 0))).toBeLessThan(0.1);
      const onIce = joints('crouch', 0).map((p) => p.add(new THREE.Vector3(0, 1.25, 0.7)));
      expect(furthest(joints('haul-out', 1), onIce)).toBeLessThan(0.05);
    });
    it('moves without jumps', () => {
      // Some of these are meant to be sudden.
      const sudden: Partial<Record<AnyClip, number>> = { sneeze: 0.42, found: 0.35, tumble: 0.45, wobble: 0.2, leap: 0.5, plop: 0.25, bumped: 0.4, 'haul-out': 0.25, 'bear-run': 0.18, 'push-bike': 0.16 };
      for (const clip of ['film', 'sob', 'egg-on', 'out-cold', 'get-up', 'load', 'count', 'sneeze', 'found', 'tumble', 'slide', 'swim', 'wobble', 'shiver', 'leap', 'cling', 'haul-out', 'strut', 'plop', 'bumped', 'tend', 'bear', 'bear-run', 'limp', 'heave', 'heave-left', 'skid', 'skid-left', 'dive', 'crawl', 'pedal', 'no-hands', 'push-bike'] as const) {
        const { seconds, once } = CLIPS[clip], frames = Math.round(seconds * 30);
        for (let f = 0; f < frames; f++) {
          const next = once ? (f + 1) / frames : ((f + 1) % frames) / frames;
          expect(furthest(joints(clip, f / frames), joints(clip, next)), `${clip} at frame ${f}`).toBeLessThan(sudden[clip] ?? 0.14);
        }
      }
    });
    it('touches the other one at the moment that a blow lands', () => {
      const up = new THREE.Vector3(0, 1, 0);
      // How far ahead of somebody's middle their chin, belly and toes are, on guard.
      const front = { head: 0.2, gut: 0.12, legs: 0.2 }, height = { head: [1, 1.6], gut: [0.55, 1.1], legs: [0, 0.2] };
      for (const [id, move] of Object.entries(MOVES) as [MoveId, Move][]) {
        expect(FIGHTING[id].seconds, id).toBe(move.takes);
        for (const at of move.lands) {
          const p = joints(id, at / move.takes);
          const past = (b: number, by: number) => p[b].clone().addScaledVector(up.clone().applyQuaternion(solver.rot[b]), by);
          const tips = id === 'headbutt' ? [past(B.head, 0.29).add(new THREE.Vector3(0, 0, 0.27))] : move.with === 'body' ? [p[B.armL].clone().add(new THREE.Vector3(0, 0, 0.1))]
            : move.with === 'foot' ? [past(B.footL, -0.1), past(B.footR, -0.1)] : [past(B.handL, -0.1), past(B.handR, -0.1)];
          const tip = tips.reduce((a, b) => (a.z > b.z ? a : b));
          expect(Math.abs(tip.z + front[move.at] - move.near), `${id} at ${at} s reaches ${tip.z.toFixed(2)} m`).toBeLessThan(0.07);
          expect(Math.abs(tip.x), id).toBeLessThan(0.2);
          expect(tip.y, id).toBeGreaterThan(height[move.at][0]);
          expect(tip.y, id).toBeLessThan(height[move.at][1]);
        }
      }
    });
    it('begins and ends every blow on guard', () => {
      for (const id of Object.keys(MOVES) as FightClip[]) expect(furthest(joints(id, 0), joints(id, 1)), id).toBeLessThan(0.02);
    });
    it('never bends a knee or an ankle the wrong way', () => {
      const x = new THREE.Vector3(), z = new THREE.Vector3(), q = new THREE.Quaternion();
      for (const clip of [...Object.keys(FIGHTING), 'walk', 'run', 'haul-out', 'sneak'] as AnyClip[]) for (let u = 0; u <= 1; u += 0.02) {
        joints(clip, u);
        for (const [hip, thigh, shin, foot] of [[B.hips, B.thighL, B.shinL, B.footL], [B.hips, B.thighR, B.shinR, B.footR]]) {
          // Seen from the hips, the front of the thigh is what faces ahead when the leg swings back down.
          const own = q.copy(solver.rot[hip]).invert().multiply(solver.rot[thigh]), leg = z.set(0, -1, 0).applyQuaternion(own);
          const knee = x.set(0, 0, 1).applyQuaternion(own).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(leg.clone(), new THREE.Vector3(0, -1, 0)));
          expect(knee.z, `${clip} at ${u.toFixed(2)}, the knee`).toBeGreaterThan(0);
          const toes = z.set(0, 0, 1).applyQuaternion(solver.rot[foot]), leaning = toes.dot(x.set(0, 0, 1).applyQuaternion(solver.rot[shin]));
          expect(leaning, `${clip} at ${u.toFixed(2)}, the foot`).toBeGreaterThan(-0.45);
        }
      }
    });
    it('swaps what they hold for a phone, and pockets it when the hands are busy', () => {
      const crowd = new PeopleCrowd();
      const i = crowd.add({ appearance: someone, gear: { ...noGear(), held: items.find(([, m]) => m.slot === 'held')![0] }, tool: 'phone' });
      const shown = () => { crowd.update(0.016); crowd.prepare(); return crowd.object.children.filter((c) => c.visible && /_0_seen$/.test(c.name)).map((c) => c.name); };
      crowd.play(i, 'film');
      expect(shown()).toContain('tool_phone_0_seen');
      expect(shown()).not.toContain(`${items.find(([, m]) => m.slot === 'held')![0]}_0_seen`);
      crowd.play(i, 'sob');
      expect(shown()).not.toContain('tool_phone_0_seen');
    });
  });
  it('changes one slot at a time', () => {
    const f = createFigure(someone);
    const shown = () => f.object.children.filter((c) => c.visible && /_0_seen$/.test(c.name)).map((c) => c.name);
    expect(shown()).toContain('plain_top_0_seen');
    f.wear('top', 'hoodie');
    expect(shown()).toContain('hoodie_0_seen');
    expect(shown()).not.toContain('plain_top_0_seen');
    expect(shown()).toContain('plain_legs_0_seen');
    f.wear('top', null);
    expect(shown()).toContain('plain_top_0_seen');
  });
  it('changes a look without touching the clothes', () => {
    const f = createFigure(someone);
    f.wear('top', 'hoodie');
    f.restyle({ ...someone, head: 'tail' });
    const shown = f.object.children.filter((c) => c.visible && /_0_seen$/.test(c.name)).map((c) => c.name);
    expect(shown).toEqual(expect.arrayContaining(['hoodie_0_seen', 'hair_tail_full_0_seen', 'face_tail_0_seen', 'mouth_tail_happy_0_seen']));
    expect(shown).not.toContain('hair_bob_0_seen');
  });
  it('has every head in every mood, with hair for every hat', () => {
    for (const head of HEADS) {
      for (const level of [0, 1, 2]) {
        const all = [shape(`face_${head}`, level), ...CUTS.map((cut) => shape(`hair_${head}_${cut}`, level)), ...(level < 2 ? MOODS.map((mood) => shape(`mouth_${head}_${mood}`, level)) : [])];
        for (const g of all) expect(g && sound(g) && g.index!.count > 0, `${head} at ${level}`).toBe(true);
      }
      for (const cut of ['full', 'hat']) expect(triangles(shape(`far_${head}_${cut}`, 3)!)).toBeLessThan(400);
      expect(triangles(shape(`face_${head}`, 2)!)).toBeLessThan(triangles(shape(`face_${head}`, 0)!) / 5);
      for (const [hat] of items.filter(([, i]) => i.slot === 'hat')) {
        const cut = cutFor(hat, fitOf(head)), sits = seat(hat, fitOf(head));
        expect(cut === null || CUTS.includes(cut), hat).toBe(true);
        expect(sits.length === 6 && sits.every(Number.isFinite) && sits[5] > 0, `${hat} on ${head}`).toBe(true);
      }
    }
  });
  it('closes the eyes of every head', () => {
    for (const head of HEADS) for (const level of [0, 1]) {
      const lids = Array.from(shape(`face_${head}`, level)!.getAttribute('aAnim').array).filter((v, i) => i % 4 === 0 && v > 9.5);
      expect(Math.max(...lids), head).toBeGreaterThan(10.1);
      expect(Math.max(...lids), head).toBeLessThan(10.45);
    }
  });
  it('gives everybody from before there were heads the one that is most like theirs', () => {
    expect(headLike({ beard: 'full', hair: 'bald' })).toBe('beard');
    expect(headLike({ hair: 'afro' })).toBe('curls');
    expect(HEADS).toContain(headLike({}));
    expect(HEADS).toContain(headLike({ hair: 'something-odd', beard: 'none' }));
  });
  it('draws everyone in a crowd that keeps growing', () => {
    const crowd = new PeopleCrowd();
    for (let i = 0; i < 3000; i++) crowd.setTransform(crowd.add({ appearance: someone, gear: noGear() }), i, 0, 0, 0);
    crowd.update(0.016);
    crowd.prepare();
    const body = crowd.object.children.find((c) => c.name === 'plain_top_0_seen') as THREE.Mesh<THREE.InstancedBufferGeometry>;
    expect(body.geometry.instanceCount).toBe(3000);
    crowd.remove(5);
    crowd.prepare();
    expect(body.geometry.instanceCount).toBe(2999);
  });
  it('keeps the tomato on people who move about, and has none on a ride', () => {
    const crowd = new PeopleCrowd(), i = crowd.add({ appearance: someone, gear: noGear() });
    // Stains and tilts share the last number of the third cell.
    const { place } = crowd as unknown as { place: { data: Float32Array; offset(i: number, cell: number): number } };
    const shared = () => place.data[place.offset(i, 2) + 3];
    crowd.setStain(i, 0.6);
    crowd.setTransform(i, 1, 0, 0, 0);
    expect(shared()).toBeCloseTo(0.6);
    crowd.setTransform(i, 1, 9, 0, 0, Math.PI / 2, 1);
    crowd.setStain(i, 0.3);
    expect(shared()).toBeGreaterThan(4096);
    crowd.setTransform(i, 1, 0, 0, 0);
    expect(shared()).toBe(0);
  });
});

describe('beast', () => {
  it('has sound animations whose blows land inside the clip', () => {
    const pose = new BeastPose(), out = new Float32Array(BEAST_BONES * 12);
    for (const [clip, info] of Object.entries(BEAST.clips) as [BeastClip, (typeof BEAST.clips)[BeastClip]][]) {
      for (let u = 0; u <= 1; u += 0.05) { solve(poseOf(clip, pose, u, u * info.seconds), out); expect(out.every(Number.isFinite), `${clip} at ${u}`).toBe(true); }
      if (info.hits) expect(info.hits.time).toBeLessThan(info.seconds);
    }
  });
});

it('has every shape of a crowd ready after its rehearsal, so that none is made in the middle of a shot', () => {
  const crowd = new PeopleCrowd();
  for (const _ of crowd.rehearse());
  const made = crowd.object.children.length, r = rng(5);
  const any = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  for (let i = 0; i < 400; i++) {
    const gear = Object.fromEntries(SLOTS.map((slot) => [slot, r() < 0.3 ? null : any(items.filter(([, i]) => i.slot === slot))[0]])) as Gear;
    const p = crowd.add({ appearance: { ...someone, head: any(HEADS) }, gear, tool: any([null, null, 'phone', 'crate', 'fishing-rod', 'cardboard-box', 'medic-bag', 'paint-gun', 'paint-splat'] as const) });
    crowd.setTransform(p, (i % 20) * 2 - 20, 0, -3 - Math.floor(i / 20) * 5, 0);
    crowd.play(p, any(Object.keys(CLIPS) as AnyClip[]));
  }
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
  for (const back of [2, 40]) {
    camera.position.set(0, 3, back);
    crowd.update(0);
    crowd.prepare(camera);
    expect(crowd.object.children.some((m) => m.visible)).toBe(true);
    expect(crowd.object.children.length).toBe(made);
  }
});

it('keeps shapes as they were in a file', () => {
  const plain = (n: number, size: number, f: (i: number) => number) => Array.from({ length: n * size }, (_, i) => f(i));
  const one = { pos: [0, 0, 0, 1, 0, 0, 0, 2, 0], nor: [0, 0, 1, 0, 0, 1, 0, 0, 1], col: plain(3, 4, (i) => (i % 4 === 3 ? 0 : 0.5)), mat: plain(3, 4, (i) => i % 4), bone: plain(3, 4, () => 0), anim: [0, 0, 0, 0, 8, 1, 2, 3, 8, 1, 2, 3], loc: plain(3, 4, () => 0), locN: plain(3, 4, (i) => (i % 4 === 3 ? 1 : 0)), idx: [0, 1, 2] };
  const { shapes, notes } = read(write([['one', one]], { hello: 1 }, (idx) => idx)), g = shapes.get('one')!;
  expect(notes).toEqual({ hello: 1 });
  expect(Array.from(g.index!.array)).toEqual([0, 1, 2]);
  one.pos.forEach((v, i) => expect(g.getAttribute('position').array[i]).toBeCloseTo(v, 3));
  expect(Array.from(g.getAttribute('aAnim').array)).toEqual(one.anim);
  expect(g.getAttribute('aColor').getX(0)).toBeCloseTo(0.5, 2);
  expect(g.getAttribute('normal').getZ(2)).toBeCloseTo(1);
});

describe('buildings that rise piece by piece', () => {
  const parts = [...PLANS.flatMap(({ id }) => SITES[id].parts), towerFloor(1), towerFloor(2)];
  const models = [...new Set(parts.map((p) => p.model))];

  it('show nothing above the height that is built, and everything in the end', () => {
    for (const id of models) for (const lod of [0, 2] as Lod[]) {
      const whole = buildModel(id, 0, lod), { min, max } = whole.boundingBox!, count = whole.index!.count;
      const shape = whole.clone(), g = new Growing(shape, min.y, max.y);
      const y = shape.getAttribute('position');
      let before = 0;
      for (const share of [0, 0.25, 0.5, 0.9]) {
        g.set(share);
        const { count: drawn } = shape.drawRange, height = min.y + (max.y - min.y) * share;
        expect(drawn, id).toBeGreaterThanOrEqual(before);
        before = drawn;
        for (let i = 0; i < drawn; i++) expect(y.getY(shape.index!.getX(i))).toBeLessThan(height + 0.03);
      }
      expect(before, id).toBeGreaterThan(0);
      g.set(1);
      expect(shape.drawRange.count, id).toBe(count);
      expect(Array.from(y.array), id).toEqual(Array.from(whole.getAttribute('position').array));
    }
  });

  it('cast no shadow when it would fall where none are drawn', () => {
    const field = new WorldField(), camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 3000), towards = new THREE.Vector3(0.6, 0.5, 0.42).normalize(), middle = new THREE.Vector3(10, 0, -20);
    camera.position.set(0, 5, 0);
    field.add('library', { x: 0, y: 0, z: -400, yaw: 0 });
    const casts = (z: number, reach: number) => {
      field.prepare(camera, 1080, { middle: middle.clone().setZ(z), towards, reach, haze: 1000 });
      return field.live.filter((b) => b.count > 0).map((b) => b.mesh.castShadow);
    };
    casts(-400, 90);
    expect(casts(-400, 90)).toEqual([true]);
    expect(casts(-20, 90)).toEqual([false]);
    // The same as what the sun's own camera says, all around the edge.
    const sun = new THREE.OrthographicCamera(-90, 90, 90, -90, 1, 5000), view = new View(), seen = new THREE.Frustum(), ball = new THREE.Sphere(undefined, 6);
    sun.position.copy(middle).addScaledVector(towards, 2500);
    sun.lookAt(middle);
    sun.updateMatrixWorld();
    seen.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse));
    view.daylight = { middle, towards, reach: 90, haze: 1000 };
    let inside = 0;
    for (let x = -300; x <= 300; x += 15) for (let z = -300; z <= 300; z += 15) {
      ball.center.set(x, 3, z);
      const shades = view.shades(x, 3, z, 6);
      expect(shades, `${x} ${z}`).toBe(seen.intersectsSphere(ball));
      if (shades) inside++;
    }
    expect(inside).toBeGreaterThan(50);
  });

  it('are left out once the haze has swallowed them, unless they are huge', () => {
    const field = new WorldField(), camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 3000), towards = new THREE.Vector3(0.6, 0.5, 0.42).normalize();
    camera.position.set(0, 5, 0);
    field.add('library', { x: 0, y: 0, z: -600, yaw: 0 });
    const drawn = (haze: number) => { field.prepare(camera, 1080, { middle: camera.position, towards, reach: 90, haze }); return field.live.some((b) => b.count > 0 && b.mesh.name.startsWith('library')); };
    expect(drawn(1000)).toBe(true);
    drawn(1000);
    expect(drawn(430)).toBe(false);
    field.move(1, { x: 0, y: 0, z: -600, yaw: 0, scale: 4 });
    expect(drawn(430)).toBe(true);
  });

  it('leave nothing behind when they are finished or taken away', () => {
    const field = new WorldField(), camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 5, 30);
    const at = { x: 0, y: 0, z: 0, yaw: 0 }, house = field.add('library', at);
    field.grow(house, 0.5);
    field.prepare(camera);
    const open = field.object.children.length;
    expect(open).toBe(1);
    field.grow(house, 0.6);
    field.prepare(camera);
    expect(field.object.children.length).toBe(open);
    field.remove(house);
    expect(field.object.children.length).toBe(0);
    const other = field.add('library', at);
    field.grow(other, 0.5);
    field.prepare(camera);
    field.grow(other, 1);
    field.prepare(camera);
    expect(field.object.children.length).toBe(1);
    expect(field.live.length).toBe(1);
  });
});
