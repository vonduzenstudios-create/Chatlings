/** How much somebody has said in chat lately. Whoever chats more is on camera more. */

/** `said` is how many messages that was worth when they wrote the last one, at a game time of `at`. Older ones count for less and less. */
export interface Chatter { said: number; at: number }

export const SILENT: Chatter = { said: 0, at: -1e9 };

/** After so many seconds a message counts for half. */
const HALVES = 240;
/** Flooding the chat with messages gets nobody on camera: no more than one counts in so many seconds. */
const COUNTS_EVERY = 5;
/** So many messages make a lively chatter. More than that add less and less. */
const LIVELY = 3;

const left = ({ said, at }: Chatter, time: number) => (said ? said * 0.5 ** (Math.max(0, time - at) / HALVES) : 0);

export function said(c: Chatter, time: number): Chatter {
  return time - c.at < COUNTS_EVERY ? c : { said: left(c, time) + 1, at: time };
}

/** 0 for residents and for players who aren't around, and from 0.2 for somebody who has gone quiet to 1 for somebody who chats all the time. */
export const liveliness = (c: Chatter | null, time: number): number => (c ? 0.2 + 0.8 * (1 - Math.exp(-left(c, time) / LIVELY)) : 0);
