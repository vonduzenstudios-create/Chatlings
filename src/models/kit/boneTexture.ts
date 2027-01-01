import * as THREE from 'three';

/** Cells across for one frame: three for each of up to 24 bones, and three places of a person's body, see PIVOTS. */
export const BONE_CELLS = 75;
/** Where a person's hips, neck and the middle of their head are. Parts of a body grow and shrink round these. */
export const PIVOTS = { hips: 72, neck: 73, head: 74 } as const;
/** Graphics cards refuse textures of more than 8192 rows, so after this many the next ones go beside them. The shader does the same sum. */
export const BONE_ROWS = 4096;

/** Puts frames, one row of BONE_CELLS after another, in a texture that any graphics card takes. */
export function boneTexture(frames: Float32Array): THREE.DataTexture {
  const rows = frames.length / (BONE_CELLS * 4), columns = Math.ceil(rows / BONE_ROWS), height = Math.min(rows, BONE_ROWS);
  let data = frames as Float32Array<ArrayBuffer>;
  if (columns > 1) {
    data = new Float32Array(BONE_CELLS * columns * height * 4);
    for (let r = 0; r < rows; r++) data.set(frames.subarray(r * BONE_CELLS * 4, (r + 1) * BONE_CELLS * 4), ((r % BONE_ROWS) * columns + Math.floor(r / BONE_ROWS)) * BONE_CELLS * 4);
  }
  const texture = new THREE.DataTexture(data, BONE_CELLS * columns, height, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}
