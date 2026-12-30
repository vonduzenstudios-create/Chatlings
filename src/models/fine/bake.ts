/// <reference types="node" />
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MOODS } from '../people/body';
import { CUTS } from '../people/fit';
import { HEADS } from '../people/looks';
import { write } from './file';
import { buildHead, FACES } from './heads';
import { join, type Shape } from './mesh';
import { PIECES, WORN } from './person';
import { order, rough, simpler } from './simpler';

/**
 * Works out the detailed models of people and writes them to files, because it takes too long to do while the game runs:
 * node --import tsx src/models/fine/bake.ts [body] [quiff...] [--draft] [--redo=tee,shoes]
 *
 * Each has one file for close by (_0) and one for everything else (_1): the player website needs little more than the second.
 */
const args = process.argv.slice(2), draft = args.includes('--draft') ? 1.8 : 1, only = args.filter((a) => !a.startsWith('--'));
const flag = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const dir = new URL('./baked/', import.meta.url);

type Named = [string, Shape][];
function save(file: string, shapes: Named, notes: Record<string, unknown> = {}) {
  const b = gzipSync(write(shapes, notes, order), { level: 9 });
  writeFileSync(new URL(`${file}.bin`, dir), b);
  console.log(`${file}: ${Math.round(b.length / 1024)} KB`, shapes.map(([n, s]) => `${n} ${s.idx.length / 3}`).join(', '));
}

async function body() {
  // Every piece on a processor of its own. Pieces that didn't change are kept from last time.
  const keep = process.env.PIECES ?? '/tmp/pieces', redo = flag('redo')?.split(','), names = Object.keys(PIECES);
  mkdirSync(keep, { recursive: true });
  const todo = names.filter((n) => !redo || redo.includes(n) || !existsSync(`${keep}/${n}.json`));
  const work = async () => { for (let n = todo.shift(); n; n = todo.shift()) await new Promise<void>((done, fail) => spawn(process.execPath, ['--import', 'tsx', process.argv[1], `--piece=${n}`, `--to=${keep}/${n}.json`, ...(draft > 1 ? ['--draft'] : [])], { stdio: 'inherit' }).on('exit', (c) => (c ? fail(new Error(n)) : done()))); };
  await Promise.all([work(), work(), work(), work()]);
  const raw = Object.fromEntries(names.map((n) => [n, JSON.parse(readFileSync(`${keep}/${n}.json`, 'utf8')) as Shape]));
  const at = ([[0.13, 0.004], [0.04, 0.01], [0.012, 0.04]] as const).map(([share, error], lod) => Object.entries(WORN).map(([name, pieces]): [string, Shape] => [`${name}_${lod}`, join(...pieces.map((n) => simpler(raw[n], /laces|details/.test(n) ? share * 3 : share, error)))]));
  save('body_0', at[0]);
  save('body_1', [...at[1], ...at[2]]);
}

function head(who: keyof typeof FACES) {
  const h = buildHead(FACES[who], draft), near: Named = [], rest: Named = [];
  // From afar the eyes and the smile matter most.
  ([[0.1, 0.0025, 0.7, 0.0008], [0.03, 0.012, 0.3, 0.003], [0.006, 0.05, 0.07, 0.012]] as const).forEach(([share, error, eyes, fine], lod) => {
    const to = lod ? rest : near, bits = [simpler(h.skin, share, error), simpler(h.features, eyes, fine), ...(h.whiskers ? [simpler(h.whiskers, share, error)] : [])];
    // Across the street the mouth is part of the face, and always smiles.
    if (lod === 2) bits.push(simpler(h.mouths.happy, eyes, fine));
    else for (const mood of MOODS) to.push([`mouth_${who}_${mood}_${lod}`, simpler(h.mouths[mood], eyes, fine)]);
    to.push([`face_${who}_${lod}`, join(...bits)]);
    for (const cut of CUTS) to.push([`hair_${who}_${cut}_${lod}`, simpler(h.hair[cut], share * 1.2, error * 0.5)]);
  });
  rest.push([`tears_${who}_1`, simpler(h.tears, 0.6, 0.002)]);
  // A few triangles each, for whoever is far away.
  for (const cut of ['full', 'hat'] as const) rest.push([`far_${who}_${cut}_3`, join(rough(h.skin, 90), rough(h.hair[cut], 110), ...(h.whiskers ? [rough(h.whiskers, 50)] : []))]);
  save(`${who}_0`, near);
  save(`${who}_1`, rest, { fit: h.fit });
}

if (flag('piece')) writeFileSync(flag('to')!, JSON.stringify(PIECES[flag('piece')!](draft)));
else {
  mkdirSync(dir, { recursive: true });
  if (!only.length || only.includes('body')) await body();
  for (const who of HEADS) if (!only.length || only.includes(who)) head(who);
}
