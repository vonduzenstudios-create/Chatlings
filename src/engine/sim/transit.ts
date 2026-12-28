/** Where the train is at a given time. A pure function, so the camera can plan ahead. */
export const TRAIN_PERIOD = 110;
const APPROACH = 16;
const STOP = 14;
const LEAVE = 18;
export const TRAIN_STOP_X = -4;
const FAR = 190;

export interface TrainState { x: number; running: boolean; atStation: boolean }

export function trainAt(t: number): TrainState {
  const p = ((t % TRAIN_PERIOD) + TRAIN_PERIOD) % TRAIN_PERIOD;
  if (p < APPROACH) {
    const k = 1 - p / APPROACH;
    return { x: TRAIN_STOP_X - FAR * k * k, running: true, atStation: false };
  }
  if (p < APPROACH + STOP) return { x: TRAIN_STOP_X, running: true, atStation: true };
  if (p < APPROACH + STOP + LEAVE) {
    const k = (p - APPROACH - STOP) / LEAVE;
    return { x: TRAIN_STOP_X + FAR * k * k, running: true, atStation: false };
  }
  return { x: -FAR, running: false, atStation: false };
}
