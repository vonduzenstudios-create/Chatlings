import type { Vec3 } from '../../shared/layout';

/**
 * The two long bridges to the islands: a stone one to Arena Island and one of rope and timber to the Wilds. Each runs straight from
 * one bank to the other. To move or stretch one, change its ends in `ENDS`: the shape, the paths, the pictures and the
 * cameras all follow. No three.js in here, and nothing of the land, which has to know where the bridges come down.
 */

export type BridgeId = 'gladiator' | 'wobbly';

/** Where the deck begins and ends, and the height that people walk on there. */
export const ENDS: Record<BridgeId, { from: Vec3; to: Vec3 }> = {
  gladiator: { from: { x: 64, y: 0, z: 90 }, to: { x: -10, y: 1.5, z: 272 } },
  wobbly: { from: { x: -58, y: 11, z: -3738 }, to: { x: -78, y: 8, z: -3938 } },
};
/** On Arena Island: the way from the bridge to the avenue, and up that to the gate of the Colosseum. */
export const TO_COLOSSEUM: readonly { x: number; z: number }[] = [{ x: -12, z: 279 }, { x: -18, z: 286 }, { x: -28, z: 292 }, { x: -37, z: 295 }, { x: -40, z: 301 }, { x: -40, z: 308 }];

export interface Bridge {
  id: BridgeId;
  from: Vec3; to: Vec3;
  length: number;
  /** The way from `from` to `to`, as everywhere: 0 is +z. */
  yaw: number;
  /** Half of the width that people walk on. */
  half: number;
  /** It is drawn in this many pieces of the same length. */
  pieces: number;
  /** Height of the deck, this far along. */
  deck(s: number): number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** `bow` is how much higher the middle is than a straight line, or lower, below 0. */
function straight(id: BridgeId, half: number, piece: number, bow: (length: number) => number, odd = false): Bridge {
  const { from, to } = ENDS[id], length = Math.hypot(to.x - from.x, to.z - from.z), high = bow(length);
  let pieces = Math.max(3, Math.round(length / piece));
  if (odd && pieces % 2 === 0) pieces--;
  return {
    id, from, to, length, half, pieces, yaw: Math.atan2(to.x - from.x, to.z - from.z),
    deck: (s) => { const t = clamp(s / length); return from.y + (to.y - from.y) * t + 4 * high * t * (1 - t); },
  };
}

export const BRIDGES: Record<BridgeId, Bridge> = {
  /** Every piece is one arch, from the middle of a pier to the middle of the next, so there is an arch in the middle for the boats. */
  gladiator: straight('gladiator', 3.6, 21, (l) => Math.min(12, l * 0.056), true),
  wobbly: straight('wobbly', 1.6, 18, (l) => -Math.min(9, l * 0.036)),
};
export const BRIDGE_LIST: readonly Bridge[] = Object.values(BRIDGES);

/** A place on a bridge: this far along, and so far to the left of people who walk from `from` to `to`. */
export function onBridge(b: Bridge, s: number, side = 0): Vec3 {
  const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  return { x: b.from.x + sin * s + cos * side, y: b.deck(s), z: b.from.z + cos * s - sin * side };
}

/** The other way round: how far along a bridge a place is, and how far to the left of its middle. */
export function alongBridge(b: Bridge, x: number, z: number): { s: number; side: number } {
  const dx = x - b.from.x, dz = z - b.from.z, sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  return { s: dx * sin + dz * cos, side: dx * cos - dz * sin };
}

/** The bridge that is here, seen from above, with `margin` metres on each side. */
export function bridgeAt(x: number, z: number, margin = 0): { bridge: Bridge; s: number; side: number } | null {
  for (const bridge of BRIDGE_LIST) {
    const { s, side } = alongBridge(bridge, x, z);
    if (s > -margin && s < bridge.length + margin && Math.abs(side) < bridge.half + margin) return { bridge, s, side };
  }
  return null;
}

/** Height of the deck where somebody can stand, or null off the bridges. */
export function deckAt(x: number, z: number): number | null {
  const on = bridgeAt(x, z);
  return on && on.s >= 0 && on.s <= on.bridge.length ? on.bridge.deck(on.s) : null;
}

/** Level ground at both ends of a bridge: how far behind the end its middle is, how large it is, and how far it takes to meet the land. */
const BANK: Record<BridgeId, { back: number; r: number; edge: number }> = { gladiator: { back: 3, r: 6, edge: 3.5 }, wobbly: { back: 6, r: 11, edge: 12 } };
/** How far the ground stays below the deck, because walls stand on it, or because the deck hangs in the air. */
const HEADROOM: Record<BridgeId, number> = { gladiator: 0.4, wobbly: 1.5 };
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The land near a bridge, for land that would be `h` high without it: level where people step on and off, and nowhere above the deck. */
export function banked(x: number, z: number, h: number): number {
  for (const b of BRIDGE_LIST) {
    const { s, side } = alongBridge(b, x, z), { back, r, edge } = BANK[b.id];
    if (s < -back - r - edge || s > b.length + back + r + edge || Math.abs(side) > r + edge) continue;
    for (const [end, off] of [[b.from, s + back], [b.to, s - b.length - back]] as const) h += (end.y - 0.05 - h) * (1 - smooth(r, r + edge, Math.hypot(off, side)));
    const low = b.deck(s) - 0.05 - HEADROOM[b.id] * smooth(0, 5, Math.min(s, b.length - s));
    if (s > 0 && s < b.length && h > low) h += (low - h) * (1 - smooth(b.half + 1.5, b.half + 9, Math.abs(side)));
  }
  return h;
}

// --- The stone bridge -------------------------------------------------------

/** The piers of the Gladiator Bridge: half as wide as they are along it, and how far the balconies on top stick out. */
export const PIER = { half: 1.9, balcony: 2.1, long: 2.3 };
/** How far along the middles of the piers are, both banks included. */
export const piersOf = (b: Bridge) => Array.from({ length: b.pieces + 1 }, (_, i) => (b.length * i) / b.pieces);
/** Where a boat that sails to the east or west at about this z goes through the middle of an arch. */
export function throughArch(z: number): number {
  const b = BRIDGES.gladiator, a = b.length / b.pieces, i = Math.floor(alongBridge(b, b.from.x + ((z - b.from.z) / (b.to.z - b.from.z)) * (b.to.x - b.from.x), z).s / a);
  return onBridge(b, (Math.max(0, Math.min(b.pieces - 1, i)) + 0.5) * a).z;
}
/** The top of an arch is this far below the deck. */
export const CROWN = 1.7;
/** The towers of the gates at both ends stand this far along, and the arch between them is this wide and high. */
export const GATE = { at: 4, half: 3.7, high: 6.4 };

// --- The rope bridge --------------------------------------------------------

/** The towers of the Wobbly Bridge: how far in from the ends they stand, half the way between their legs, and how high the ropes hang there. */
export const TOWER = { at: 3, half: 2.5, high: 10.5 };
/** Height of the big ropes above the deck in the middle of the bridge. */
export const LOWEST = 1.5;
/** Height of the big ropes, this far along, between the two towers. Behind those they go down to the ground, which is part of the tower. */
export function ropeAt(b: Bridge, s: number): number {
  const a = TOWER.at, e = b.length - TOWER.at, t = clamp((s - a) / (e - a)), low = b.deck(b.length / 2) + LOWEST, line = b.deck(a) + TOWER.high + (b.deck(e) - b.deck(a)) * t;
  return line - 4 * ((b.deck(a) + b.deck(e)) / 2 + TOWER.high - low) * t * (1 - t);
}
