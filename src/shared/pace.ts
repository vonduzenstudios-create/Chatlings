/**
 * How fast everything grows. All the numbers to turn when the game feels too quick or too slow are in this file.
 * What players have already earned stays theirs when they change: a level is worked out from experience, so a new curve moves everybody at once.
 */
export const PACE = {
  /** Experience, from work, prizes and deliveries alike. 1 is what `XP_PER_MINUTE` and the prizes say. */
  experience: 0.5,
  /** The part of what they cut, dig up and catch that people keep. They are paid for all of it. */
  gathering: 0.5,
  /** Residents never go offline, so they learn at a tenth of a player's speed. Otherwise nobody could keep up with them. */
  residents: 0.1,
};

/** Computer-run people in the live town. About two in five of them take part in an event, next to every player who enters. */
export const RESIDENTS = 150;

// --- Levels ---------------------------------------------------------------

/** Out of reach for now: it takes decades without a break. */
export const MAX_LEVEL = 99;

/** Each level takes more than the one before, first by a whole step and then by more and more. */
const FIRST_LEVEL = 60, STEEPER = 1.08;

/** Experience to get from one level to the next. None at the highest. */
export const xpForNext = (level: number) => (level < MAX_LEVEL ? Math.round(FIRST_LEVEL * level * STEEPER ** (level - 1)) : 0);

// --- Skills ---------------------------------------------------------------

export const MAX_SKILL = 1000;

/** Active minutes to get from one point of a skill to the next: a few at first, an hour from about 160 on, and most of a day near the top. */
export const minutesForNext = (level: number) => 3 + level / 5 + level ** 2 / 1000;
