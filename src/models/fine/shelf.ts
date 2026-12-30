import type * as THREE from 'three';
import type { Fit } from '../people/fit';
import { HEADS, type HeadId } from '../people/looks';
import { read } from './file';

/**
 * The detailed models of people, worked out beforehand by bake.ts. The town fetches them all before it opens; a page
 * that shows one character fetches what it needs when it needs it, and draws them simpler until then.
 */
export type FileName = 'body_0' | 'body_1' | `${HeadId}_0` | `${HeadId}_1`;
const NAMES: FileName[] = ['body_1', 'body_0', ...HEADS.flatMap((h) => [`${h}_1`, `${h}_0`] as const)];
const urls = import.meta.glob<string>('./baked/*.bin', { query: '?url', import: 'default', eager: true });

const shapes = new Map<string, THREE.BufferGeometry>(), fits = new Map<string, Fit>(), asked = new Map<FileName, Promise<void>>(), waiting = new Set<() => void>(), here = new Set<FileName>();

async function unzip(url: string): Promise<Uint8Array> {
  const zipped = await (await fetch(url)).arrayBuffer();
  return new Uint8Array(await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
/** Where the files come from. Tests read them from the disk instead. */
let source: (name: FileName) => Promise<Uint8Array> = (name) => unzip(urls[`./baked/${name}.bin`]);
export const readFrom = (from: typeof source) => { source = from; };

export function fetchModels(...names: FileName[]): Promise<void> {
  return Promise.all(names.map((name) => {
    let p = asked.get(name);
    if (!p) {
      p = source(name).then((b) => {
        const all = read(b);
        for (const [id, g] of all.shapes) shapes.set(id, g);
        if (all.notes.fit) fits.set(name.slice(0, -2), all.notes.fit as Fit);
        here.add(name);
        for (const tell of [...waiting]) tell();
      });
      // Tried again the next time that somebody asks.
      p.catch(() => asked.delete(name));
      asked.set(name, p);
    }
    return p;
  })).then(() => {});
}
/** Whether all of these have arrived. */
export const has = (...names: FileName[]) => names.every((n) => here.has(n));
/** Everything there is, for the town. */
export const fetchPeople = () => fetchModels(...NAMES);

/** Runs `fn` whenever more models have arrived. Returns a function that stops it. */
export function onArrival(fn: () => void): () => void {
  waiting.add(fn);
  return () => void waiting.delete(fn);
}

const PLAIN_FIT: Fit = { crown: { x: 1, z: 1, y: 1, dz: 0, dy: 0 }, band: { x: 1, z: 1, dz: 0, dy: 0 }, hood: { x: 1, z: 1, y: 1, dz: 0 }, top: { up: 0, cut: 'full', chin: -0.28, x: 0.262 }, over: 0 };
/** How hats have to be resized for a head. */
export const fitOf = (head: string): Fit => fits.get(head) ?? PLAIN_FIT;

/** A shape at a level of detail, or null until its file has arrived. */
export const shape = (name: string, level: number): THREE.BufferGeometry | null => shapes.get(`${name}_${level}`) ?? null;
