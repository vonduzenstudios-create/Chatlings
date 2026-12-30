/**
 * How hats sit on the eight heads. Hats are modelled on one plain skull (HEAD in body.ts). A few numbers per head say how
 * to resize them, so that a hat is made once and fits everybody. The numbers are measured when a head is worked out
 * (fine/heads.ts) and saved with it. The graphics card does the sum: see HAT_SEAT in kit/material.ts.
 */

/** Hair in four cuts: as it is, under a hat, under something tied round the head, and under what covers the ears. */
export const CUTS = ['full', 'hat', 'band', 'low'] as const;
export type Cut = (typeof CUTS)[number];

export interface Fit {
  /** For what sits on the crown: how much wider, deeper and taller, and how far to move it. */
  crown: { x: number; z: number; y: number; dz: number; dy: number };
  /** For what is tied round it: tighter. */
  band: { x: number; z: number; dz: number; dy: number };
  /** For what covers the whole head. */
  hood: { x: number; z: number; y: number; dz: number };
  /** For what stands on top of the hair: how much higher, whether the hair has to be pressed down for it, and where the chin is. */
  top: { up: number; cut: Cut; chin: number; x: number };
  /** For what floats above the hair. */
  over: number;
}

/** The height on the plain skull at which hats sit. */
export const SITS = 0.11;

export const SEATS = { crown: 1, band: 2, hood: 3, top: 4, over: 5 } as const;
/** How each hat sits. Whatever isn't listed is an ordinary hat on the crown. */
const KIND: Record<string, keyof typeof SEATS> = { headband: 'band', 'flower-crown': 'band', 'party-hat': 'top', 'golden-halo': 'over', 'frog-hood': 'hood', 'knight-helm': 'hood', 'beast-skull': 'hood' };

/** Which cut of hair goes with a hat, or none at all. */
export function cutFor(hat: string | null, fit: Fit): Cut | null {
  if (!hat) return 'full';
  switch (KIND[hat] ?? 'crown') {
    case 'over': return 'full';
    case 'top': return fit.top.cut;
    case 'band': return 'band';
    case 'hood': return hat === 'beast-skull' ? 'low' : null;
    case 'crown': return 'hat';
  }
}

/** What the graphics card needs to put a hat on a head: up to five numbers, and which kind of hat it is. */
export function seat(hat: string, fit: Fit): [number, number, number, number, number, number] {
  const kind = KIND[hat] ?? 'crown', { crown: c, band: b, hood: h, top: t } = fit, k = SEATS[kind];
  switch (kind) {
    case 'crown': return [c.x, c.z, c.y, c.dz, c.dy, k];
    case 'band': return [b.x, b.z, b.dz, b.dy, 0, k];
    case 'hood': return [h.x, h.z, h.y, h.dz, 0, k];
    case 'top': return [t.up, t.chin, t.x, 0, 0, k];
    case 'over': return [fit.over, 0, 0, 0, 0, k];
  }
}
