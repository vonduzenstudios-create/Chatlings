import type * as THREE from 'three';
import type { Fit } from './heads';
import { unpack } from './mesh';

const files = import.meta.glob<string>('./baked/*.bin', { query: '?url', import: 'default', eager: true }), shapes = new Map<string, THREE.BufferGeometry[]>();

/** Fetches every model first. Usually they are part of the page itself. */
export async function load() {
  await Promise.all(Object.entries(files).sort().map(async ([path, url]) => {
    const [, name, lod] = path.match(/([a-z_]+)_(\d)\.bin$/)!;
    let b: Uint8Array<ArrayBuffer>;
    if (url.startsWith('data:')) {
      const text = atob(url.slice(url.indexOf(',') + 1));
      b = new Uint8Array(text.length);
      for (let k = 0; k < b.length; k++) b[k] = text.charCodeAt(k);
    } else b = new Uint8Array(await (await fetch(url)).arrayBuffer());
    if (!shapes.has(name)) shapes.set(name, []);
    shapes.get(name)![+lod] = unpack(new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
  }));
}
const fits = import.meta.glob<Fit>('./baked/fit_*.json', { import: 'default', eager: true });
/** How hats have to be resized for a head. */
export const fitOf = (head: string) => fits[`./baked/fit_${head}.json`];
/** A better model at every level of detail there is. */
export function baked(name: string): THREE.BufferGeometry[] {
  const out = shapes.get(name) ?? [];
  if (!out.length) console.warn(`${name} has not been baked`);
  return out;
}
