import type * as THREE from 'three';
import { Slot, type PaintSpec } from '../kit/paint';
import { Sculpt, type Lod } from '../kit/sculpt';
import { Fine } from './fine';
import { TILE, type TileId } from './tiles';

/** What clothes and tools are made of, where it isn't cotton for clothes and nothing in particular for the rest. */
const MADE_OF: Record<string, TileId> = {
  'straw-hat': TILE.canvas, 'newspaper-hat': TILE.none, 'rain-hat': TILE.none, 'party-hat': TILE.none, 'flower-crown': TILE.none, 'miners-helmet': TILE.none, 'viking-helmet': TILE.none,
  'propeller-cap': TILE.canvas, 'fish-hat': TILE.none, crown: TILE.none, 'knight-helm': TILE.none, 'golden-halo': TILE.none, 'crown-of-the-deep': TILE.none, 'beast-skull': TILE.none,
  'cowboy-hat': TILE.leather, 'pirate-hat': TILE.leather,
  dungarees: TILE.denim, 'leather-jacket': TILE.leather, raincoat: TILE.none, 'chainmail-shirt': TILE.none, 'knights-plate': TILE.none, 'dragon-scale-mail': TILE.none, 'storm-coat': TILE.leather, 'puffy-vest': TILE.none,
  'patched-trousers': TILE.denim, 'fishing-waders': TILE.none, 'leather-chaps': TILE.leather, 'plate-greaves': TILE.none, 'comet-leggings': TILE.none,
  sandals: TILE.leather, 'rubber-boots': TILE.none, 'wooden-clogs': TILE.wood, 'swim-fins': TILE.none, 'roller-skates': TILE.leather, 'pirate-boots': TILE.leather, 'winged-boots': TILE.leather, sabatons: TILE.none, 'moon-boots': TILE.none,
  satchel: TILE.leather, quiver: TILE.leather, 'fishing-creel': TILE.canvas, 'turtle-shell': TILE.none, guitar: TILE.wood, parrot: TILE.none, jetpack: TILE.none, 'butterfly-wings': TILE.none, 'dragon-wings': TILE.leather,
  'walking-stick': TILE.wood, 'wooden-sword': TILE.wood, slingshot: TILE.wood, bow: TILE.wood, 'medic-bag': TILE.leather, crate: TILE.wood, umbrella: TILE.canvas, slung_bow: TILE.wood, 'slung_wooden-sword': TILE.wood, slung_slingshot: TILE.wood,
};
const CLOTHES = new Set(['hat', 'top', 'legs', 'feet', 'back']);

/** The game's own shapes, rounder close by and with a surface that suits them. */
class Garment extends Fine {
  constructor(lod: Lod, private made: TileId) { super(lod, true); }
  override seg(n: number) { return this.lod === 0 ? Math.round(n * 1.5) : super.seg(n); }
  protected override tileFor(p: PaintSpec): TileId {
    if (p.slot === Slot.skin) return TILE.skin;
    // Buckles, blades and buttons.
    return (p.shine ?? 0) >= 0.4 || p.glow ? TILE.none : this.made;
  }
}

export function garment(name: string, build: (s: Sculpt) => void, lod: Lod, slot?: string): THREE.BufferGeometry {
  // From afar nobody can tell what it is made of.
  const s = lod === 2 ? new Sculpt(lod, true) : new Garment(lod, MADE_OF[name] ?? (slot && CLOTHES.has(slot) ? TILE.canvas : TILE.none));
  build(s);
  return s.build();
}
