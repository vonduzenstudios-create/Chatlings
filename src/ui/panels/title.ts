import type { StreamState } from '../../shared';
import { el, setText } from '../dom';

/** Longer titles, such as a winner's long name, get smaller letters. */
const LONG = 20;

/** The large title across the main camera while an event opens. */
export class TitlePanel {
  private readonly text = el('span', 'title-text');
  private readonly note = el('span', 'title-note');
  private readonly band = el('div', 'title-band', this.text, this.note);

  constructor(root: HTMLElement) {
    root.append(this.band);
  }

  /** Whether a title is up, so the rest of the picture can make way. */
  update(title: StreamState['title']): boolean {
    this.band.classList.toggle('is-shown', Boolean(title));
    // The old words stay while the band leaves the picture.
    if (!title) return false;
    setText(this.text, title.text);
    setText(this.note, title.note);
    this.text.classList.toggle('is-long', title.text.length > LONG);
    return true;
  }
}
