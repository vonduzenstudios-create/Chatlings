import type { ModelId } from '../../models/catalogue';
import { facingIn, GUILDS } from './square';

/**
 * Every house in town. A home is saved as the number of its front door, so a number must stay with its house for good.
 * Move a house by changing where it stands. A new one can have any number up to 200 that isn't here yet.
 */
const ALONG_THE_STREETS: readonly House[] = [
  [27, 'house_6', 74.6, -26.3, 1.78, 548568],
  [31, 'house_5', 63.7, -95.6, 2.36, 549495],
  [33, 'house_6', 88, -86.3, -1.26, 557553],
  [40, 'house_2', -22, -121.4, 0.15, 978757],
  [44, 'house_5', 56.8, -101.2, 2.56, 623729],
  [50, 'house_5', 63.2, -116.9, -0.56, 303205],
  [52, 'house_5', 55.2, -120.9, -0.33, 36947],
  [54, 'house_5', 49, -105.6, 2.82, 892934],
  [58, 'house_2', -83.2, -2.9, 1.48, 403326],
  [60, 'house_2', -79.3, -20.3, 1.18, 241730],
  [66, 'house_5', 46.5, -123.3, -0.2, 527032],
  [70, 'house_5', 40.6, -107.4, 2.98, 876517],
  [74, 'house_5', 32.2, -124.6, -0.04, 862536],
  [76, 'house_5', 31.6, -108.2, 3.11, 985807],
  [86, 'house_6', 85.1, -94.5, -1.17, 463711],
  [100, 'house_6', 69.4, -88.5, 2.02, 301893],
  [110, 'house_6', 80.3, -102.8, -0.86, 773073],
  [112, 'house_5', 23.5, -124.8, 0.05, 452223],
  [114, 'house_6', 73.3, -110.0, -0.35, 476567],
  [116, 'house_2', -78.2, -28.6, 1.4, 876887],
  [118, 'house_2', 92, -13.4, -1.54, 523570],
  [120, 'house_6', 93.8, 11.2, -1.55, 311345],
  [122, 'house_5', 14.4, -123.9, 0.07, 684809],
  [124, 'house_2', 91.6, -22.5, -1.4, 413130],
  [126, 'house_5', 5.2, -123.1, 0.09, 522215],
  [130, 'house_5', -31.5, -119.2, 0.23, 744371],
  [132, 'house_4', 91.7, -5.9, -1.71, 409943],
  // Along the long street in the east, on either side of the way to the square.
  [72, 'house_2', 74.2, -61.5, 1.55, 23],
  [134, 'house_6', 74, -70.8, 1.66, 118402],
  [136, 'house_5', 73.9, -34.6, 1.62, 640219],
  [138, 'house_4', 91.6, -66, -1.62, 301177],
  [140, 'house_2', 90.6, -75.4, -1.45, 77410],
  [142, 'house_6', 90.9, -52, -1.57, 215588],
  [144, 'house_5', 91, -41.5, -1.57, 930246],
];

/** One row: the number of its front door, the model, where it stands, which way its front looks, its seed, and which of the doors of the model it is. */
export type House = readonly [door: number, model: ModelId, x: number, z: number, yaw: number, seed: number, which?: number];

/**
 * The guild houses, shoulder to shoulder in the northern half of the town square. Each has two front doors with a home behind
 * each. West of the town hall first, and then east of it, both from the hall outwards.
 */
const GUILD_DOORS: Record<-1 | 1, readonly (readonly [number, number])[]> = {
  [-1]: [[21, 78], [23, 80], [25, 84], [29, 88], [34, 89], [36, 92], [38, 94]],
  1: [[46, 98], [48, 102], [56, 104], [62, 106], [64, 108], [68, 128], [42, 96]],
};
/** What colours they get depends on these. Picked so that no two neighbours are alike. */
const SEEDS = [93, 90, 13, 42, 9, 22, 50, 134, 39, 52, 12, 33, 41, 23];
const guildHouses = ([-1, 1] as const).flatMap((side) => GUILD_DOORS[side].flatMap((doors, i): House[] => {
  const { x, z, yaw } = facingIn(side * (GUILDS.from - (i + 0.5) * GUILDS.wide), GUILDS.r), model = (['guild_house_1', 'guild_house_2', 'guild_house_3'] as const)[(i * 2 + (side > 0 ? 1 : 0)) % 3];
  return doors.map((door, which): House => [door, model, x, z, yaw, SEEDS[i + (side > 0 ? GUILD_DOORS[-1].length : 0)], which]);
}));

export const HOUSES: readonly House[] = [...ALONG_THE_STREETS, ...guildHouses].sort((a, b) => a[0] - b[0]);
