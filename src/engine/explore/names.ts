import type { BiomeId } from '../../shared/mobs';
import { pick, type Rng } from '../sim/rng';

/** What new places are called. Whoever gets there first is in the name, for good. */

const NOUNS: Record<BiomeId, readonly string[]> = {
  mumblewood: ['Thicket', 'Grove', 'Tangle', 'Backwoods', 'Glade'],
  brrrlands: ['Icebox', 'Snowfield', 'Cold Shoulder', 'Drift', 'Chill'],
  grumble: ['Cinders', 'Hot Spot', 'Slag Heap', 'Scorch', 'Ashtray'],
  gloop: ['Bog', 'Puddle', 'Wet Patch', 'Swamp', 'Soggy Bottom'],
  sizzle: ['Dunes', 'Mirage', 'Sandbox', 'Dry Spell', 'Sunburn'],
  hollow: ['Hollow', 'Echo', 'Glimmer', 'Violet Hills', 'Crystals'],
};
const ANYWHERE = ['Shortcut', 'Detour', 'Mistake', 'Last Idea', 'Rest', 'Folly', 'Corner', 'Lookout', 'Reward', 'Secret', 'Back Garden', 'Wrong Turn', 'Elbow', 'Triumph'];
const SEAS = ['Deep', 'Sea', 'Shallows', 'Gulf', 'Current', 'Big Puddle', 'Expanse'];

const own = (name: string) => `${name}\u2019${/s$/i.test(name) ? '' : 's'}`;
const fresh = (r: Rng, words: readonly string[], name: (word: string) => string, taken: ReadonlySet<string>) => {
  for (let i = 0; i < 12; i++) { const n = name(pick(r, words)); if (!taken.has(n)) return n; }
  for (let i = 2; ; i++) { const n = `${name(words[0])} ${i}`; if (!taken.has(n)) return n; }
};

export const nameRegion = (r: Rng, by: string, biome: BiomeId, taken: ReadonlySet<string>) => fresh(r, r() < 0.55 ? NOUNS[biome] : ANYWHERE, (w) => `${own(by)} ${w}`, taken);
export const nameSea = (r: Rng, by: string, taken: ReadonlySet<string>) => fresh(r, SEAS, (w) => `The ${by} ${w}`, taken);

/** Kevin gives Kevinland, New Kevin or Kevinia. What people put round their chat names doesn't belong on a map. */
export function nameContinent(r: Rng, by: string, taken: ReadonlySet<string>): string {
  const bare = by.replace(/^x+_+|_+x+$/gi, '').replace(/^[\W\d_]+|[\W\d_]+$/g, '') || by, words = (/[^_\s]/.test(bare) ? bare : 'Somebody').split(/[_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1));
  const full = words.join(' '), root = full.length > 14 ? words[0] : words[0] + words.slice(1).join('').toLowerCase(), ia = `${root.replace(/[aeiou]$/i, '')}ia`;
  return fresh(r, [`${root}land`, ia, `New ${full}`, `Great ${full}`, `${root}tania`, `Upper ${full}`], (w) => w, taken);
}
