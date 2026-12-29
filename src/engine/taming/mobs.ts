import type { Mob, MobKind } from '../../shared';
import { pick, type Rng } from '../sim/rng';

const NAMES = [
  'Biscuit', 'Pickle', 'Waffles', 'Mochi', 'Turnip', 'Noodle', 'Peanut', 'Pudding', 'Clover', 'Button', 'Radish', 'Muffin', 'Dumpling', 'Pepper', 'Nugget', 'Sprout',
  'Mabel', 'Gus', 'Olive', 'Bean', 'Truffle', 'Moss', 'Bramble', 'Crumpet', 'Fig', 'Hazel', 'Juniper', 'Kevin', 'Marmalade', 'Nutmeg', 'Otto', 'Parsnip', 'Potato', 'Rhubarb',
  'Sir Fluffington', 'Tofu', 'Gravy', 'Barnaby', 'Duchess', 'Ziggy', 'Meatball', 'Princess', 'Professor', 'Steve', 'Sheriff', 'Wobbles', 'Captain', 'Doris', 'Banjo', 'Pumpkin',
];

export function newMob(r: Rng, kind: MobKind, look: number, others: readonly Mob[]): Mob {
  const free = NAMES.filter((n) => !others.some((m) => m.name === n));
  return { kind, look, name: pick(r, free) };
}
