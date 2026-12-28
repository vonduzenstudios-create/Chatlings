import type { Scene } from '../engine';
import type { HideFacts } from '../engine/games/hide/hide';
import type { GameStatus } from '../engine/games/game';
import type { Desk } from './desk';
import type { Jukebox } from './jukebox';

/** Hide and seek. Counting, sneezing and being found belong to people, so most of it is in town.ts. This is the band's part. */

/** Seconds between two of its remarks. */
const REMARK = 5;

export class HideMusic {
  private latest = -Infinity;
  private next = 0;

  constructor(private desk: Desk, private jukebox: Jukebox) {}

  update({ status, time, shot }: Pick<Scene, 'status' | 'time' | 'shot'>) {
    const facts = status.game?.id === 'hide' ? (status.game as GameStatus<HideFacts>).facts : null;
    if (!facts) return;
    const news = facts.marks.filter((m) => m.at > this.latest);
    if (!news.length) return;
    this.latest = Math.max(...news.map((m) => m.at));
    // Only for somebody whom the audience is looking at.
    const seen = news.find((m) => m.kind === 'found' && time - m.at < 1 && shot.subjects.includes(m.id));
    if (!seen || time < this.next || status.game!.left < 2) return;
    this.next = time + REMARK;
    this.desk.duck(0.35, this.jukebox.sting('found', 0.75, 0.25));
  }
}
