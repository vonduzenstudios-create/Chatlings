import type { GameBoard } from '../../shared';
import { el, setText } from '../dom';

/** The bar turns red below this. */
const LOW = 0.25;

/** Something that everybody fights together: its health across the top of the picture, and how far it has come. */
export class BossBar {
  private readonly name = el('span', 'bo-name');
  private readonly text = el('span', 'bo-text');
  private readonly fill = el('div', 'bo-fill');
  private readonly lost = el('div', 'bo-lost');
  private readonly bar = el('div', 'bo-bar', this.lost, this.fill);
  private readonly come = el('div', 'bo-come');
  private readonly wayText = el('span', 'bo-way-text');
  private readonly way = el('div', 'bo-way', el('div', 'bo-line', this.come), this.wayText);
  private readonly node = el('div', 'boss', el('div', 'bo-top', this.name, this.text), this.bar, this.way);

  constructor(root: HTMLElement) {
    this.node.hidden = true;
    root.append(this.node);
  }

  /** The height that it covers, so that name tags can keep clear. 0 when there is nothing to fight. */
  get height(): number { return this.node.hidden ? 0 : this.node.offsetTop + this.node.offsetHeight; }

  /** Whether it is on screen, so that the weather can make way. */
  update(bar: GameBoard['bar'] | null): boolean {
    // Filled from the start, not from the last fight.
    this.node.classList.toggle('is-fresh', this.node.hidden === true);
    this.node.hidden = !bar;
    if (!bar) return false;
    setText(this.name, bar.name);
    setText(this.text, bar.text);
    for (const part of [this.fill, this.lost]) part.style.transform = `scaleX(${Math.max(0, bar.value).toFixed(4)})`;
    this.node.classList.toggle('is-low', bar.value < LOW);
    this.way.hidden = !bar.way;
    if (!bar.way) return true;
    this.come.style.width = `${(Math.min(1, bar.way.value) * 100).toFixed(1)}%`;
    setText(this.wayText, bar.way.text);
    return true;
  }
}
