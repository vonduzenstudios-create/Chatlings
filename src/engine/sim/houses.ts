import type { ModelId } from '../../models/catalogue';
import { onBend, BEND } from './square';

/**
 * Every house in town. A home is saved as the number of its front door, so a number must stay with its house for good.
 * Move a house by changing where it stands. A new one can have any number up to 200 that isn't here yet.
 */
const ALONG_THE_STREETS: readonly House[] = [
  [27, 'house_6', 72.6, -26.3, 1.88, 548568],
  [31, 'house_5', 63.7, -41.6, 2.36, 549495],
  [33, 'house_6', 88, -32.3, -1.26, 557553],
  [40, 'house_2', -22, -67.4, 0.15, 978757],
  [44, 'house_5', 56.8, -47.2, 2.56, 623729],
  [50, 'house_5', 63.2, -62.9, -0.56, 303205],
  [52, 'house_5', 55.2, -66.9, -0.33, 36947],
  [54, 'house_5', 49, -51.6, 2.82, 892934],
  [58, 'house_2', -83.2, -2.9, 1.48, 403326],
  [60, 'house_2', -78.9, -20.3, 1.18, 241730],
  [66, 'house_5', 46.5, -69.3, -0.2, 527032],
  [70, 'house_5', 40.6, -53.4, 2.98, 876517],
  [74, 'house_5', 32.2, -70.6, -0.04, 862536],
  [76, 'house_5', 31.6, -54.2, 3.11, 985807],
  [86, 'house_6', 85.1, -40.5, -1.17, 463711],
  [100, 'house_6', 69.4, -34.5, 2.02, 301893],
  [110, 'house_6', 80.3, -48.8, -0.86, 773073],
  [112, 'house_5', 23.5, -70.8, 0.05, 452223],
  [114, 'house_6', 73.3, -56, -0.35, 476567],
  [116, 'house_2', -75.8, -28.1, 1.13, 876887],
  [118, 'house_2', 92, -13.4, -1.54, 523570],
  [120, 'house_6', 93.8, 11.2, -1.55, 311345],
  [122, 'house_5', 14.4, -69.9, 0.07, 684809],
  [124, 'house_2', 91, -22.5, -1.4, 413130],
  [126, 'house_5', 5.2, -69.1, 0.09, 522215],
  [130, 'house_5', -31.5, -65.2, 0.23, 744371],
  [132, 'house_4', 91.7, -5.9, -1.71, 409943],
];

/** One row: the number of its front door, the model, where it stands, which way its front looks, its seed, and which of the doors of the model it is. */
export type House = readonly [door: number, model: ModelId, x: number, z: number, yaw: number, seed: number, which?: number];

/**
 * The guild houses, shoulder to shoulder in the two bends of the town square. Each has two front doors with a home behind
 * each. West of the town hall first, and then east of it, both from the hall outwards.
 */
const GUILDS: Record<-1 | 1, readonly (readonly number[])[]> = {
  [-1]: [[21, 78], [23, 80], [25, 84], [29, 88], [34, 89], [36, 92], [38, 94], [42, 96]],
  1: [[46, 98], [48, 102], [56, 104], [62, 106], [64, 108], [68, 128], [72]],
};
/** What colours they get depends on these. Picked so that no two neighbours are alike. */
const SEEDS = [93, 90, 13, 42, 9, 22, 50, 23, 134, 39, 52, 12, 33, 41, 75];
/** How much of a bend one of them takes up, how far from the middle of the bend it stands, and where the first one begins, after the tavern or the bank. */
const WIDE = 0.1615, AWAY = BEND.r + 0.4 + 3.5, FIRST = 1.5;
const guildHouses = ([-1, 1] as const).flatMap((side) => GUILDS[side].flatMap((doors, i): House[] => {
  const { x, z, yaw } = onBend(side, FIRST - (i + 0.5) * WIDE, AWAY), model = (['guild_house_1', 'guild_house_2', 'guild_house_3'] as const)[(i * 2 + (side > 0 ? 1 : 0)) % 3];
  return doors.map((door, which): House => [door, model, x, z, yaw, SEEDS[i + (side > 0 ? GUILDS[-1].length : 0)], which]);
}));

export const HOUSES: readonly House[] = [...ALONG_THE_STREETS, ...guildHouses].sort((a, b) => a[0] - b[0]);
