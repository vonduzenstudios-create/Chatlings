import type { FaithId } from '../../shared';
import { el, setText } from '../dom';

/** Someone's level, in a white circle beside their name. The ring around it shows their faith. It jumps when they reach a new level. */
export class LevelBadge {
  readonly node = el('span', 'level-badge');
  private level = NaN;
  private faith: FaithId | null = null;

  constructor(level = 1, faith: FaithId | null = null) { this.show(level, faith); }

  /** `sameOne` is false when the badge goes to somebody else. */
  show(level: number, faith: FaithId | null, sameOne = true): void {
    if (faith !== this.faith) {
      this.faith = faith;
      // styles.css has a ring for each.
      if (faith) this.node.dataset.faith = faith;
      else delete this.node.dataset.faith;
    }
    if (level === this.level) return;
    const rose = sameOne && level > this.level;
    this.level = level;
    setText(this.node, String(level));
    this.node.classList.remove('rose');
    if (rose) {
      // Asking for the width makes the browser start the jump again, should the last one still be going.
      void this.node.offsetWidth;
      this.node.classList.add('rose');
    }
  }
}
