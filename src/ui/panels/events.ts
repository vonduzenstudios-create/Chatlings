import type { ArenaState, GameBoard, StreamState } from '../../shared';
import { el, setText } from '../dom';
import { clock, count, wait } from '../format';

/** Shortest a row of the upcoming list may get before rows are left out. */
const MIN_ROW = 76;
const SCORES_SHOWN = 5;
/** During a battle the leaders share their space with the latest knockouts. */
const FIGHTERS_SHOWN = 3;
const KNOCKOUTS_SHOWN = 4;
const JUST_NOW = 3;

type Shown = Pick<StreamState, 'live' | 'upcoming' | 'entrants' | 'arena' | 'board'>;
interface Row { rank?: string; who: string; player: boolean; what: string }
interface Block { heading: string; rows: Row[] }

/** The top of the panel: a name, a number, and a line under each. */
export function headline({ live, upcoming, arena, board }: Shown): [title: string, value: string, note: string, until: string] {
  if (board) return [board.name, board.value, board.note, board.until];
  if (arena) return battle(arena);
  const next = upcoming[0];
  if (live) return [live.name, clock(live.endsIn), `Type ${live.command} to join in`, 'left'];
  if (typeof next?.joined === 'number') return [next.name, clock(next.startsIn), `Type ${next.command} to join in`, 'to start'];
  return [next?.name ?? '', clock(next?.startsIn ?? 0), 'Coming up next', ''];
}

function battle({ phase, left, storm, winner }: ArenaState): [string, string, string, string] {
  if (phase === 'won') return ['Arena', 'Over', winner ? `${winner} won` : '', ''];
  if (phase !== 'fight' || !storm) return ['Arena', count(left), 'Entries are closed', 'fighters'];
  return ['Arena', `${count(left)} left`, storm.closing ? 'The storm is closing in' : 'Storm closes in', clock(storm.seconds)];
}

/** Empty lists are left out. */
const boardBlocks = ({ blocks }: GameBoard): Block[] => blocks.filter((b) => b.rows.length)
  .map(({ heading, rows }) => ({ heading, rows: rows.map(({ rank, name, player, text }) => ({ rank, who: name, player, what: text })) }));

/** What fills the space between the headline and the later events. */
function blocks({ live, entrants, arena, board }: Shown): Block[] {
  if (board) return boardBlocks(board);
  if (arena && arena.phase !== 'fight' && arena.phase !== 'won') return [];
  const scores = (live?.scores ?? []).map((s, i): Row => ({ rank: String(i + 1), who: s.name, player: s.player, what: s.score }));
  if (arena) {
    const out: Block[] = [];
    if (scores.length) out.push({ heading: 'Most knockouts', rows: scores.slice(0, FIGHTERS_SHOWN).map((s) => ({ ...s, what: s.what.split(' ')[0] })) });
    if (arena.knockouts.length) out.push({ heading: 'Just knocked out', rows: arena.knockouts.slice(0, KNOCKOUTS_SHOWN).map((k) => ({ who: k.name, player: k.player, what: `by ${k.by ?? 'the storm'}` })) });
    return out;
  }
  if (live) return [{ heading: scores.length ? 'In the lead' : 'Nobody has scored yet', rows: scores.slice(0, SCORES_SHOWN) }];
  if (entrants.length) return [{ heading: 'Just entered', rows: entrants.slice(0, SCORES_SHOWN).map((e) => ({ who: e.name, player: e.player, what: e.ago < JUST_NOW ? 'just now' : `${wait(e.ago)} ago` })) }];
  return [];
}

/** The event people can join right now: one they are gathering for, or the one under way. */
export function openEvent({ live, upcoming }: Pick<StreamState, 'live' | 'upcoming'>) {
  if (live) return live;
  const next = upcoming[0];
  return next && typeof next.joined === 'number' ? next : null;
}

/** The next event and the ones after it. While an event is on, its live scoreboard, and for the arena who is in and who is out. */
export class EventsPanel {
  private readonly title = el('h1', 'ev-title');
  private readonly value = el('span', 'ev-value');
  private readonly note = el('span');
  /** What the clock counts towards, under the clock. */
  private readonly until = el('span');
  private readonly head = el(
    'div',
    'ev-head',
    el('div', 'ev-top', this.title, this.value),
    el('div', 'ev-note', this.note, this.until),
  );
  private readonly joinedNumber = el('span', 'ev-joined-number');
  private readonly joined = el('div', 'ev-joined', this.joinedNumber, 'joined so far');
  private joinedShown = Infinity;
  private readonly scores = el('div', 'ev-scores');
  private readonly list = el('div', 'ev-list');
  private scoresKey = '';
  private listKey = '';
  private waits: HTMLElement[] = [];

  constructor(root: HTMLElement) {
    root.append(this.head, this.joined, this.scores, this.list);
  }

  update(state: Shown): void {
    const { live, upcoming, arena, board } = state;
    const next = live ? undefined : upcoming[0];
    const event = live ?? next;
    const open = openEvent({ live, upcoming });
    this.head.hidden = !event;
    this.head.classList.toggle('is-live', open !== null);
    if (event) {
      const [title, value, note, until] = headline(state);
      setText(this.title, title);
      setText(this.value, value);
      setText(this.note, note);
      setText(this.until, until);
    }

    this.joined.hidden = typeof open?.joined !== 'number' || arena !== null || board !== null;
    this.showJoined(open?.joined ?? Infinity);

    const parts = blocks(state);
    this.scores.hidden = !parts.length;
    const scoresKey = JSON.stringify(parts);
    if (scoresKey !== this.scoresKey) {
      this.scoresKey = scoresKey;
      this.scores.replaceChildren(...parts.flatMap(({ heading, rows }) => [el('span', 'ev-heading', heading), ...rows.map(drawRow)]));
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

  /** Each time more people join, the number jumps a little, so chat sees that it worked. */
  private showJoined(n: number): void {
    if (n === this.joinedShown) return;
    if (n > this.joinedShown && this.joinedNumber.getAnimations().length === 0) {
      this.joinedNumber.animate([{ transform: 'scale(1.3)' }, { transform: 'none' }], { duration: 280, easing: 'ease-out' });
    }
    this.joinedShown = n;
    setText(this.joinedNumber, count(n));
  }
}

function drawRow({ rank, who, player, what }: Row): HTMLElement {
  const row = el('div', player ? 'ev-score is-player' : 'ev-score', el('span', 'ev-who', who), el('span', 'ev-what', what));
  if (rank) row.prepend(el('span', 'ev-rank', rank));
  else row.classList.add('is-unranked');
  return row;
}
