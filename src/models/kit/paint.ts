/**
 * Paints describe how a piece of a model is coloured.
 *
 * Models have no textures. Every vertex carries a flat colour plus a few numbers that the
 * shared shader understands, so any number of different models can share one material.
 */

/** Per-instance colours that a vertex can point to instead of a fixed colour. */
export const Slot = {
  none: 0,
  skin: 1,
  hair: 2,
  /** Main colour of a character's top, or the wall colour of a building. */
  primary: 3,
  /** Colour of a character's trousers, or the roof colour of a building. */
  secondary: 4,
  /** Neighbourhood colour on characters, trim colour on buildings. */
  accent: 5,
} as const;
export type SlotId = (typeof Slot)[keyof typeof Slot];

/** How a vertex gives off light. */
export const Glow = {
  none: 0,
  /** A window: lit at night, each at its own hour. */
  window: 1,
  /** A lamp: always lit at night. */
  lamp: 2,
  /** Lit all the time. */
  always: 3,
  /** Lit all the time with a slow pulse. Used by Epic and Legendary gear. */
  pulse: 4,
  /** A wall with floodlights at its foot: at night it is lit from below, less the higher it gets. Takes snow like any wall. */
  flood: 5,
  /** Ice with light deep inside it: only at night, strongest near the ground, and it breathes slowly. */
  ice: 6,
  /** No light of its own, but neither snow nor rain stays on it, for example because it turns. */
  bare: 9,
} as const;
export type GlowId = (typeof Glow)[keyof typeof Glow];

export interface PaintSpec {
  /** sRGB hex. On a slot paint this multiplies the slot's colour, so use greys. */
  c: number;
  slot?: SlotId;
  glow?: GlowId;
  /** 0 is matt, 1 is polished metal. */
  shine?: number;
}
export type Paint = number | PaintSpec;

const grey = (v: number) => {
  const b = Math.max(0, Math.min(255, Math.round(v * 255)));
  return (b << 16) | (b << 8) | b;
};

/** A paint that takes its colour from the instance. `shade` darkens it (1 = unchanged). */
export const slot = (id: SlotId, shade = 1, shine = 0): PaintSpec => ({ c: grey(shade), slot: id, shine });

export const skin = (shade = 1) => slot(Slot.skin, shade);
export const hair = (shade = 1) => slot(Slot.hair, shade, 0.12);
export const primary = (shade = 1) => slot(Slot.primary, shade);
export const secondary = (shade = 1) => slot(Slot.secondary, shade);
export const accent = (shade = 1) => slot(Slot.accent, shade);

export const metal = (c: number, shine = 0.8): PaintSpec => ({ c, shine });
export const lit = (c: number, glow: GlowId = Glow.lamp): PaintSpec => ({ c, glow });
export const pulse = (c: number): PaintSpec => ({ c, glow: Glow.pulse, shine: 0.3 });

export const mix = (a: number, b: number, t: number): number => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return ch(16) | ch(8) | ch(0);
};
export const darker = (c: number, t = 0.2) => mix(c, 0x1b1f3a, t);
export const lighter = (c: number, t = 0.2) => mix(c, 0xfff6e0, t);

/** The world's colours. Keep new models inside this family so everything sits together. */
export const C = {
  ink: 0x24313a,
  cream: 0xf5ead2,
  white: 0xf7f4ea,
  // timber
  wood: 0xa9713f,
  woodDark: 0x74492c,
  woodLight: 0xd3a266,
  bark: 0x7a5238,
  // stone and ground
  stone: 0xa9adae,
  stoneDark: 0x767d84,
  stoneLight: 0xcfcfc6,
  brick: 0xb9593f,
  asphalt: 0x545b66,
  sand: 0xecd49a,
  dirt: 0x9a7048,
  // plants
  grass: 0x7fb75a,
  leaf: 0x5ba04f,
  leafDark: 0x3c7d4a,
  leafLight: 0x9bc85a,
  pine: 0x35705a,
  // metals
  steel: 0xb4bec8,
  steelDark: 0x6b7683,
  gold: 0xf2bd3e,
  brass: 0xc99542,
  copper: 0xc9764a,
  // brights
  red: 0xd9483b,
  coral: 0xff7a59,
  orange: 0xf0913a,
  yellow: 0xf7cf4d,
  green: 0x4fa35a,
  teal: 0x2f8f93,
  blue: 0x3f77c4,
  navy: 0x2c4470,
  purple: 0x7d55b8,
  pink: 0xee8fa9,
  // light
  glass: 0x6fa3bd,
  windowLight: 0xffc66b,
  lampLight: 0xffd98c,
} as const;
