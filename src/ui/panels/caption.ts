import type { CameraInfo } from '../../shared';
import { el, setText } from '../dom';

type Words = Pick<CameraInfo, 'shot' | 'place' | 'caption'>;

/** Milliseconds that the words stay up before others may take their place in the same shot, and before only a number in them may change. */
const WORDS_STAY = 1500, NUMBERS_STAY = 3000;

const withoutNumbers = ({ place, caption }: Words) => `${place}\n${caption}`.replace(/\d+(?:[.,]\d+)*/g, '#');

/**
 * Keeps the words still enough to read. Many of them are counted live, such as the metres that the bulls have to go.
 * A new shot brings its own words at once. During a shot they only change now and then, and then to whatever is true by that time.
 */
export class SteadyWords {
  private shown: Words = { shot: -1, place: '', caption: '' };
  private since = -Infinity;

  next(latest: Words, now: number): Words {
    const { shown } = this;
    if (latest.place === shown.place && latest.caption === shown.caption) {
      // The same words in the next shot have been read already, but they may change with it.
      if (latest.shot !== shown.shot) this.shown = latest;
      return this.shown;
    }
    const stay = withoutNumbers(latest) === withoutNumbers(shown) ? NUMBERS_STAY : WORDS_STAY;
    if (latest.shot === shown.shot && now - this.since < stay) return shown;
    this.since = now;
    return (this.shown = latest);
  }
}

/** On the main camera: where we are, and why we are looking. */
export class CaptionPanel {
  private readonly place = el('span', 'cap-place');
  private readonly line = el('span', 'cap-line');
  private readonly card = el('div', 'cap-card', this.place, this.line);
  private readonly steady = new SteadyWords();
  private shown = '';

  constructor(root: HTMLElement) {
    this.card.hidden = true;
    root.append(this.card);
  }

  update(camera: CameraInfo, now: number): void {
    const { place, caption } = this.steady.next(camera, now);
    const key = place || caption ? `${place}\n${caption}` : '';
    if (key === this.shown) return;
    this.shown = key;
    // The card slides in when it appears. While it is up, only its words change: an entrance for each of them would make it flicker.
    this.card.hidden = !key;
    this.line.hidden = !caption;
    setText(this.place, place);
    setText(this.line, caption);
    this.size = key ? { w: this.card.offsetWidth, h: this.card.offsetHeight } : null;
  }

  /** The space the card covers, so name tags can keep clear of it. Null when it is hidden. */
  size: { w: number; h: number } | null = null;
}
