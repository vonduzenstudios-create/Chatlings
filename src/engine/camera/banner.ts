export interface Title { text: string; note: string }

/** Seconds that it takes to notice a banner, and to read each of its words. Some viewers look at chat as well, or read slowly. */
const NOTICE = 1.2, PER_WORD = 0.28;
const READING: [number, number] = [2.2, 5];
/** How long a new title waits at most for the one before it to be read. Any longer and it would come too late itself. */
const PATIENCE = 1.5;
/** Seconds without any banner before one of the small stories of a game may have the next. */
const QUIET = 10;

const words = ({ text, note }: Title) => `${text} ${note}`.split(/\s+/).filter(Boolean).length;
export const readingTime = (t: Title) => Math.min(READING[1], Math.max(READING[0], NOTICE + PER_WORD * words(t)));

/** "3", "2", "1". Nobody needs time for those. */
const isCount = ({ text }: Title) => /^\d$/.test(text);
/** "Starts in 7" and "Starts in 6" are the same words. */
const sameWords = (a: Title, b: Title) => a.text === b.text && a.note.replace(/\d+/g, '#') === b.note.replace(/\d+/g, '#');

/** The large title over the main camera. Shots say what they want on it, and this sees to it that everybody can read it before it changes. */
export class Banner {
  private up: Title | null = null;
  private since = 0;
  private ended = -Infinity;
  private waitingSince: number | null = null;

  /** Call this once a frame with what the picture wants, and get what is on the screen. */
  next(wanted: Title | null, now: number): Title | null {
    const { up } = this;
    if (up && wanted && sameWords(up, wanted)) {
      this.waitingSince = null;
      return (this.up = wanted);
    }
    if (up && !this.isRead(now)) {
      if (wanted) this.waitingSince ??= now;
      if (!wanted || now - this.waitingSince! < PATIENCE) return up;
    }
    if (up && !wanted) this.ended = now;
    this.waitingSince = null;
    this.since = now;
    return (this.up = wanted);
  }

  /** Has there been time to read what is up, if anything is? */
  isRead(now: number) { return !this.up || isCount(this.up) || now - this.since >= readingTime(this.up); }

  /** Has the picture been without one for a while? */
  isQuiet(now: number) { return !this.up && now - this.ended >= QUIET; }
}
