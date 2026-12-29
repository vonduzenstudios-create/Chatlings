import type { GameBoard } from '../../shared';
import { el, setText } from '../dom';

/** Two sides against each other: their names and rounds at either end, and between them a rope with the flag on it. */
export class DuelPanel {
  private readonly sides = [0, 1].map(() => {
    const name = el('span', 'du-name'), people = el('span', 'du-people'), wins = el('span', 'du-wins');
    return { name, people, wins, node: el('div', 'du-side', name, people, wins) };
  });
  private readonly flag = el('div', 'du-flag');
  private readonly rope = el('div', 'du-rope', this.flag);
  private readonly node = el('div', 'boss duel', el('div', 'du-top', ...this.sides.map((s) => s.node)), this.rope);

  constructor(root: HTMLElement) {
    this.node.hidden = true;
    root.append(this.node);
  }

  /** The height that it covers, so that name tags can keep clear. */
  get height(): number { return this.node.hidden ? 0 : this.node.offsetTop + this.node.offsetHeight; }

  update(duel: GameBoard['duel'] | null): boolean {
    this.node.hidden = !duel;
    if (!duel) return false;
    duel.sides.forEach((side, i) => {
      const shown = this.sides[i];
      shown.node.style.setProperty('--side', side.color);
      this.rope.style.setProperty(i ? '--right' : '--left', side.color);
      setText(shown.name, side.name);
      setText(shown.people, side.people.toLocaleString('en'));
      if (shown.wins.childElementCount !== duel.wins) shown.wins.replaceChildren(...Array.from({ length: duel.wins }, () => el('i', '')));
      [...shown.wins.children].forEach((dot, n) => dot.classList.toggle('is-won', n < side.wins));
    });
    // It moves towards the side that is ahead.
    this.flag.style.left = `${(50 + 50 * Math.min(1, Math.max(-1, duel.at))).toFixed(1)}%`;
    return true;
  }
}
