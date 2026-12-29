import { el, setText } from '../dom';

/** Someone's level, in a small badge beside their name. It jumps when they reach a new one. */
export class LevelBadge {
  readonly node: HTMLElement;

  constructor(private level: number) { this.node = el('span', 'level-badge', String(level)); }

  /** True if the number changed, and with it perhaps the width. `sameOne` is false when the badge goes to somebody else. */
  show(level: number, sameOne = true): boolean {
    if (level === this.level) return false;
    const rose = sameOne && level > this.level;
    this.level = level;
    setText(this.node, String(level));
    this.node.classList.remove('rose');
    if (rose) {
      // Asking for the width makes the browser start the jump again, should the last one still be going.
      void this.node.offsetWidth;
      this.node.classList.add('rose');
    }
    return true;
  }
}
