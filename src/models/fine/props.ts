import * as THREE from 'three';
import { Structure, type Surfaces } from '../world/structure';
import { surfaces } from './material';

/** For things that ordinary Three.js meshes draw, many at once or turning in their own ways: shapes and one material with the same surfaces as everything else. */

/** A model as a plain shape, with its colour, shine and surface at every corner. */
export function propShape(build: (s: Structure) => void, lod: 0 | 1 = 0, made: Surfaces = {}): THREE.BufferGeometry {
  const s = new Structure(lod, made);
  build(s);
  const g = s.build(), from = g.getAttribute('aColor'), normal = g.getAttribute('normal'), n = from.count;
  const color = new Float32Array(n * 3), flat = new Float32Array(n * 3), shine = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    color.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3);
    flat.set([normal.getX(i), normal.getY(i), normal.getZ(i)], i * 3);
    shine[i] = from.getW(i);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(flat, 3));
  g.setAttribute('aShine', new THREE.BufferAttribute(shine, 1));
  g.deleteAttribute('aColor');
  g.deleteAttribute('aMat');
  return g;
}

/** One material for all the props of a game, so that it is ready from the start. `lit` is how much they shine by themselves, for after dark, and `gloss` is 1 for wet rubber and 0 for cloth. */
export function propMaterial(lit: { value: number }, gloss = 0.35) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.02 });
  m.onBeforeCompile = (sh) => surfaces(sh, lit, gloss);
  m.customProgramCacheKey = () => `prop-${gloss}`;
  return m;
}
