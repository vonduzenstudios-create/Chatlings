import { expect, it } from 'vitest';

/** Everything in src, as text. */
const sources = import.meta.glob<string>('/src/**/*.ts', { query: '?raw', import: 'default', eager: true });

/** Words that GLSL ES 3.00 keeps for itself. As the name of anything, they stop the shader from compiling, and nothing is drawn. */
const RESERVED = `coherent restrict readonly writeonly resource atomic_uint noperspective patch sample subroutine common partition active asm class union enum
  typedef template this goto inline noinline volatile public static extern external interface long short double half fixed unsigned superp input output
  hvec2 hvec3 hvec4 dvec2 dvec3 dvec4 fvec2 fvec3 fvec4 sampler3DRect filter sizeof cast namespace using`.split(/\s+/).join('|');
/** From a type to the end of the statement, such as "uniform float time, night;" or "vec2 at = uv;" or "float soft(vec2 p)". */
const DECLARES = /\b(?:float|int|uint|bool|[biu]?vec[234]|mat[234]|sampler\w+)\s+[a-z_][^;{}`]*/gi;
const NAMED = new RegExp(`(?<![.\\w])(${RESERVED})(?=\\s*(?:[,;=()[]|$))`, 'g');

const declarationsIn = (text: string) => [...text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, (s) => s.replace(/[^\n]/g, ' ')).matchAll(DECLARES)];
const reservedIn = (name: string, text: string) => declarationsIn(text).flatMap(({ 0: code, index }) =>
  [...code.matchAll(NAMED)].map((m) => `${name}:${text.slice(0, index + m.index).split('\n').length} ${m[1]}`));

it('gives nothing in its shaders a name that GLSL keeps for itself', () => {
  const files = Object.entries(sources).filter(([name]) => !name.endsWith('.test.ts'));
  expect(files.flatMap(([, text]) => declarationsIn(text)).length).toBeGreaterThan(400);
  expect(files.flatMap(([name, text]) => reservedIn(name, text))).toEqual([]);
});

it('would notice one', () => {
  expect(reservedIn('a.ts', '`uniform float night, long; // float half;\nvec2 soft(vec2 input) { float sample = 1.; }`')).toEqual(['a.ts:1 long', 'a.ts:2 input', 'a.ts:2 sample']);
});
