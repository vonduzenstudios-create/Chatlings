import { PRIORITY, type TickerLine } from '../../shared';
import { el } from '../dom';

/** Pixels per second. An average line is 600 to 700 px, so roughly one new line every 7 seconds. */
const SPEED = 90;
/** After a standstill of more than this, in milliseconds, what was on the strip is old news: the page was hidden, for example. */
const STANDSTILL = 5_000;
/** How often to ask again when there was nothing to say, or when the line is still on its way from the town. */
const RETRY_MS = 250;
/** Ask for a line when the end of the last one is this close to the edge of the screen, in pixels, so that it is there in time. */
const LEAD = 60;

interface Item {
  node: HTMLElement;
  width: number;
  /** The event an announcement is about. Its line is bright for as long as people can join it. */
  event: string | null;
}

/**
 * The strip along the bottom. A line is only chosen at the moment there is room
 * for it, so important news never waits behind lines picked earlier.
 */
export class TickerPanel {
  private readonly track = el('div', 'tick-track');
  private readonly items: Item[] = [];
  /** Left edge of the first item. */
  private x = 0;
  private retryIn = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly next: () => TickerLine | null,
  ) {
    root.append(this.track);
  }

  frame(openEvent: string | null, dtMs: number): void {
    if (dtMs > STANDSTILL) this.clear();
    // Keeps its speed on a slow computer too, where every picture takes long: a slower strip shows its news later.
    const dt = Math.min(dtMs, 1_000);
    const width = this.root.clientWidth;
    this.x -= (SPEED * dt) / 1000;
    this.retryIn -= dt;

    for (let first = this.items[0]; first && this.x + first.width <= 0; first = this.items[0]) {
      this.x += first.width;
      first.node.remove();
      this.items.shift();
    }

    let end = this.x + this.items.reduce((sum, i) => sum + i.width, 0);
    while (end <= width + LEAD && this.retryIn <= 0) {
      const line = this.next();
      if (!line) {
        this.retryIn = RETRY_MS;
        break;
      }
      // With nothing before it, a line enters from the right edge.
      if (this.items.length === 0) end = this.x = width;
      else if (end < width) end = this.padLast(width - end, end);
      end += this.append(line);
    }

    this.track.style.transform = `translate3d(${this.x.toFixed(2)}px, 0, 0)`;
    for (const i of this.items) i.node.classList.toggle('is-live', i.event !== null && i.event === openEvent);
  }

  private clear(): void {
    for (const i of this.items.splice(0)) i.node.remove();
    this.x = 0;
  }

  /** After a quiet spell the last line is part-way in: the next one still starts off screen. */
  private padLast(gap: number, end: number): number {
    const last = this.items[this.items.length - 1];
    if (!last || gap < 1) return end;
    last.width += gap;
    last.node.style.width = `${last.width}px`;
    return end + gap;
  }

  private append(line: TickerLine): number {
    const node = el('div', 'tick-item');
    if (line.names.length) node.append(el('span', 'tick-names', line.names.join(', ')));
    node.append(el('span', 'tick-text', line.text));
    this.track.append(node);
    const width = Math.ceil(node.getBoundingClientRect().width / this.scale());
    node.style.width = `${width}px`;
    this.items.push({ node, width, event: line.priority === PRIORITY.event ? (line.names[0] ?? null) : null });
    return width;
  }

  /** The whole stage may be drawn smaller than 1920 wide in a browser window. */
  private scale(): number {
    return this.root.getBoundingClientRect().width / this.root.offsetWidth || 1;
  }
}
