import type { ScoreRow, StreamState } from '../../shared';
import { el, setText } from '../dom';
import { clock, wait } from '../format';

/** Shortest a row of the upcoming list may get before rows are left out. */
const MIN_ROW = 76;
const SCORES_SHOWN = 5;

/** The next event and the ones after it. While an event is on, its live scoreboard. */
export class EventsPanel {
  private readonly title = el('h1', 'ev-title');
  private readonly value = el('span', 'ev-value');
  private readonly note = el('div', 'ev-note');
  private readonly head = el('div', 'ev-head', el('div', 'ev-top', this.title, this.value), this.note);
  private readonly scores = el('div', 'ev-scores');
  private readonly list = el('div', 'ev-list');
  private scoresKey = '';
  private listKey = '';
  private waits: HTMLElement[] = [];

  constructor(root: HTMLElement) {
    root.append(this.head, this.scores, this.list);
  }

  update({ live, upcoming }: Pick<StreamState, 'live' | 'upcoming'>): void {
    const next = live ? undefined : upcoming[0];
    const event = live ?? next;
    this.head.hidden = !event;
    this.head.classList.toggle('is-live', live !== null);
    if (event) {
      setText(this.title, event.name);
      setText(this.value, clock(live ? live.endsIn : (next?.startsIn ?? 0)));
      setText(this.note, live ? `Type ${live.command} to join in` : 'Coming up next');
    }

    this.scores.hidden = !live;
    const rows = live ? live.scores.slice(0, SCORES_SHOWN) : [];
    const scoresKey = JSON.stringify(rows);
    if (scoresKey !== this.scoresKey || !this.scores.firstChild) {
      this.scoresKey = scoresKey;
      this.scores.replaceChildren(
        el('span', 'ev-heading', rows.length ? 'In the lead' : 'Nobody has scored yet'),
        ...rows.map(drawScore),
      );
    }

    const later = next ? upcoming.slice(1) : upcoming;
    const shown = later.slice(0, Math.floor(this.list.clientHeight / MIN_ROW));
    const listKey = JSON.stringify(shown.map((u) => u.name));
    if (listKey !== this.listKey) {
      this.listKey = listKey;
      this.waits = shown.map(() => el('span', 'ev-wait'));
      this.list.replaceChildren(...shown.map((u, i) => el('div', 'ev-row', el('span', 'ev-name', u.name), this.waits[i])));
    }
    shown.forEach((u, i) => setText(this.waits[i], wait(u.startsIn)));
  }
}

function drawScore(row: ScoreRow, i: number): HTMLElement {
  return el(
    'div',
    row.player ? 'ev-score is-player' : 'ev-score',
    el('span', 'ev-rank', String(i + 1)),
    el('span', 'ev-who', row.name),
    el('span', 'ev-what', row.score),
  );
}
