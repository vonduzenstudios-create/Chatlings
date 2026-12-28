import type { CameraInfo } from '../../shared';
import { el, setText } from '../dom';

/** On the main camera: where we are, and why we are looking. */
export class CaptionPanel {
  private readonly place = el('span', 'cap-place');
  private readonly line = el('span', 'cap-line');
  private readonly card = el('div', 'cap-card', this.place, this.line);
  private shown = '';

  constructor(root: HTMLElement) {
    this.card.hidden = true;
    root.append(this.card);
  }

  update({ place, caption }: CameraInfo): void {
    const key = place || caption ? `${place}\n${caption}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.card.hidden = !key;
    this.line.hidden = !caption;
    setText(this.place, place);
    setText(this.line, caption);
    this.card.classList.remove('is-new');
    void this.card.offsetWidth; // restarts the entrance for the new caption
    this.card.classList.add('is-new');
    this.size = key ? { w: this.card.offsetWidth, h: this.card.offsetHeight } : null;
  }

  /** The space the card covers, so name tags can keep clear of it. Null when it is hidden. */
  size: { w: number; h: number } | null = null;
}
