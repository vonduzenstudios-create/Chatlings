import { material, MATERIALS, type MaterialId, type MaterialKind, type Materials } from './materials';

/**
 * Trade packs: people tie up what they have gathered and carry it to a far-off land on their back, where it is sold.
 * What goes into each pack and which lands buy them. No three.js in here, so the simulation, the stream page and the website share it.
 */

export type LandId = 'saltmere' | 'barleywick' | 'farhaven';

export interface Land {
  name: string;
  /** Can only be reached by ship. */
  overseas: boolean;
  /** How far it feels: as many metres as people could have walked in the time that it takes to get there, by train or by ship. The pay goes by it. */
  far: number;
  /** How many times more they pay than a land with a road to it, for the danger on the way. */
  danger: number;
}

/** A new land needs a row here, and a way to get there. */
export const LANDS: Record<LandId, Land> = {
  saltmere: { name: 'Saltmere', overseas: false, far: 480, danger: 1 },
  barleywick: { name: 'Barleywick', overseas: false, far: 300, danger: 1 },
  farhaven: { name: 'Farhaven', overseas: true, far: 800, danger: 2 },
};
export const LAND_IDS = Object.keys(LANDS) as LandId[];

export type GoodsId = 'mail' | 'timber' | 'stone' | 'fish' | 'ore' | 'smoked-fish' | 'mason' | 'foundry' | 'jewels' | 'pioneer' | 'royal';

export interface Goods {
  /** Lower case, reads on from "a" or "their": "timber pack". */
  name: string;
  /** The level of Hauling it takes to tie one up. */
  level: number;
  /** What goes in, by kind. Any sort will do, and dear sorts sell for more. */
  needs: Partial<Record<MaterialKind, number>>;
  /** How many times more the pack sells for than what is in it. */
  worth: number;
}

/** Every pack there is, in the order they are learned. A new one needs a row here and a model in src/models/people/packs.ts. */
export const GOODS: Record<GoodsId, Goods> = {
  /** For whoever has nothing to sell. They are only paid for the way. */
  mail: { name: 'sack of mail', level: 0, needs: {}, worth: 1 },
  timber: { name: 'timber pack', level: 0, needs: { wood: 5 }, worth: 1 },
  stone: { name: 'stone pack', level: 0, needs: { stone: 5 }, worth: 1 },
  fish: { name: 'barrel of fish', level: 0, needs: { fish: 4 }, worth: 1 },
  ore: { name: 'crate of ore', level: 0, needs: { ore: 5 }, worth: 1 },
  'smoked-fish': { name: 'smoked fish pack', level: 20, needs: { fish: 4, wood: 2 }, worth: 1.2 },
  mason: { name: "mason's pack", level: 60, needs: { stone: 4, wood: 3 }, worth: 1.25 },
  foundry: { name: 'foundry pack', level: 120, needs: { ore: 4, wood: 2, stone: 2 }, worth: 1.3 },
  jewels: { name: 'jewel case', level: 200, needs: { gem: 2, wood: 1 }, worth: 1.4 },
  pioneer: { name: "pioneer's pack", level: 350, needs: { wood: 3, stone: 3, fish: 3, ore: 3 }, worth: 1.5 },
  royal: { name: 'royal chest', level: 600, needs: { gem: 3, ore: 5, wood: 2 }, worth: 1.7 },
};
export const GOODS_IDS = Object.keys(GOODS) as GoodsId[];

/** A pack that somebody has tied up and not sold yet. */
export interface Pack {
  goods: GoodsId;
  /** What it would sell for right outside the trade post, in coins. The way there comes on top. */
  value: number;
  to: LandId;
}

/** What is in a pack counts for this much each, and twice what the work for it paid. */
const EACH = 4;
/** Paid for the way alone, per metre. */
const PER_METRE = 0.12;
/** What the goods fetch right outside the gate, as a part of their value, and how much more for every kilometre. */
const AT_THE_GATE = 0.6, PER_KILOMETRE = 2.2;

/** What to put in a pack: of each kind, whatever they have most of, so that rare things are kept. Null if they have too little. */
export function packingFor(id: GoodsId, have: Materials): [MaterialId, number][] | null {
  const out: [MaterialId, number][] = [];
  for (const [kind, needs] of Object.entries(GOODS[id].needs) as [MaterialKind, number][]) {
    const mine = (Object.keys(MATERIALS) as MaterialId[]).filter((m) => material(m).kind === kind && have[m]).sort((a, b) => have[b]! - have[a]! || material(a).value - material(b).value);
    let left = needs;
    for (const m of mine) {
      const n = Math.min(left, have[m]!);
      if (n) out.push([m, n]);
      left -= n;
    }
    if (left > 0) return null;
  }
  return out;
}

/** What the goods are worth before they go anywhere. */
export const valueOf = (id: GoodsId, contents: readonly (readonly [MaterialId, number])[]) =>
  Math.round(contents.reduce((sum, [m, n]) => sum + n * (EACH + 2 * material(m).value), 0) * GOODS[id].worth);

/** The coins for a pack in a land. `demand` is 1 on an ordinary day. */
export function payFor({ value }: Pick<Pack, 'value'>, land: LandId, demand = 1): number {
  const { far, danger } = LANDS[land];
  return Math.max(1, Math.round((value * demand * (AT_THE_GATE + (PER_KILOMETRE * far) / 1000) + far * PER_METRE) * danger));
}

/** "a timber pack", "an ore crate". */
export const aPack = (id: GoodsId) => `${/^[aeiou]/.test(GOODS[id].name) ? 'an' : 'a'} ${GOODS[id].name}`;
