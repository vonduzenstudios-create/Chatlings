import { DAY_LENGTH } from './climate';

/** The hours that people go to bed and get up. An hour lasts 25 to 36 seconds at night, longest in winter. */
const BED_FROM = 20.5, UP_FROM = 5;
export const isBedtime = (dayTime: number) => dayTime * 24 >= BED_FROM || dayTime * 24 < UP_FROM;

/** Seconds over which the town goes to bed, and gets up again, so that nobody does it in step. */
export const TURN_IN_OVER = 55;
export const GET_UP_OVER = 50;
/** Share of people who don't go to bed at all on any one night. */
export const NIGHT_OWLS = 0.2;
/** Whoever has just been told something by their player stays up for it. This is most of the night. */
export const STAYS_UP_FOR = 4 * 60;
/** Most people to find a way home for in one step, so that a big crowd can't stall the town. */
export const TO_BED_AT_ONCE = 30;

/** New players have no home until they have been in town for one whole day, so everybody's first night is under the stars. */
export const HOUSE_AFTER = DAY_LENGTH;
/** One resident in this many never has a home. */
export const HOMELESS_ONE_IN = 6;
