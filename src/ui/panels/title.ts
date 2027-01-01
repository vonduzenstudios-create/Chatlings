import type { StreamState } from '../../shared';
import { el, setText } from '../dom';

/** Pixels. Long words get smaller letters until they fit on one line. Below the smallest size they take two lines instead, so nothing is ever cut off. */
const TITLE = { most: 64, least: 46 }, NOTE = { most: 36, least: 30 };

/** The size at which a line that is `width` wide at the largest size fits into `room`. */
export function fitted(width: number, room: number, { most, least }: { most: number; least: number }): { size: number; wraps: boolean } {
  const size = Math.floor(Math.min(1, room / Math.max(1, width)) * most);
  return size < least ? { size: least, wraps: true } : { size, wraps: false };
}

/** The large title across the main camera, such as while an event opens. */
export class TitlePanel {
  private readonly text = el('span', 'title-text');
  private readonly note = el('span', 'title-note');
  private readonly band = el('div', 'title-band', this.text, this.note);

  constructor(root: HTMLElement) {
    root.append(this.band);
    // Words that were measured before the lettering had arrived.
    void document.fonts.ready.then(() => { this.fit(this.text, TITLE); this.fit(this.note, NOTE); });
  }

  /** Whether a title is up, so the rest of the picture can make way. */
  update(title: StreamState['title']): boolean {
    this.band.classList.toggle('is-shown', Boolean(title));
    // The old words stay while the band leaves the picture.
    if (!title) return false;
    this.write(this.text, title.text, TITLE);
    this.write(this.note, title.note, NOTE);
    return true;
  }

  private write(line: HTMLElement, words: string, sizes: typeof TITLE): void {
    if (line.textContent === words) return;
    setText(line, words);
    this.fit(line, sizes);
  }

  private fit(line: HTMLElement, sizes: typeof TITLE): void {
    line.classList.remove('wraps');
    line.style.fontSize = `${sizes.most}px`;
    const { size, wraps } = fitted(line.scrollWidth, line.clientWidth, sizes);
    line.style.fontSize = `${size}px`;
    line.classList.toggle('wraps', wraps);
  }
}
