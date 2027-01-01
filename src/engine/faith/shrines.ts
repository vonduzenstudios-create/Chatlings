import { FAITH_IDS, FAITHS, type FaithId } from '../../shared';
import { isOn, PLOTS, type Plot } from '../sim/plots';

/** Where the shrines are, far apart from each other, and how each is laid out on its plot: the idol at the back, a round court, and the way in at the front. */
export interface Shrine {
  faith: FaithId;
  plot: Plot;
  /** Which way the idol looks, as in `Placement.yaw`. Only north, south, east or west. */
  yaw: number;
  idol: 'helix_idol' | 'duck_idol' | 'cheese_idol';
  court: 'helix_court' | 'duck_court' | 'cheese_court';
}

/** Metres from the middle of the plot towards the way in: the middle of the idol, and the middle of the court and how large that is. */
export const IDOL = -11, COURT = { out: 8, r: 12 };

export const SHRINES: Record<FaithId, Shrine> = {
  // Up in the mountains, where it was dug out.
  helix: { faith: 'helix', plot: PLOTS.helixshrine, yaw: 0, idol: 'helix_idol', court: 'helix_court' },
  // In the dry dunes near the Deep End, which makes the bath all the more of a wonder.
  duck: { faith: 'duck', plot: PLOTS.duckshrine, yaw: Math.PI / 2, idol: 'duck_idol', court: 'duck_court' },
  // Among the farms near Barleywick, and down the wind from them.
  cheese: { faith: 'cheese', plot: PLOTS.cheeseshrine, yaw: Math.PI, idol: 'cheese_idol', court: 'cheese_court' },
};

/** A point measured from the middle of the plot: metres to the right of somebody who looks at the idol, and out towards the way in. */
export function onShrine({ plot, yaw }: Pick<Shrine, 'plot' | 'yaw'>, right: number, out: number): { x: number; z: number } {
  const sin = Math.round(Math.sin(yaw)), cos = Math.round(Math.cos(yaw));
  return { x: plot.x + right * cos + out * sin, z: plot.z - right * sin + out * cos };
}

/** Whose shrine a place is. */
export const faithOfPlace = (place: string): FaithId | undefined => FAITH_IDS.find((id) => FAITHS[id].shrine === place);

/** Round a shrine no tree may hide it from whoever comes up the path, or from the cameras. */
const OPEN = 14;
export const nearShrine = (x: number, z: number, room = 0) => FAITH_IDS.some((id) => isOn(SHRINES[id].plot, x, z, OPEN + room));
