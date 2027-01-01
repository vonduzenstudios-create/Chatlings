import { MOST_BARS, type ArenaState, type EventChart, type EventResults, type StreamState } from '../../shared';
import { el, setText } from '../dom';
import { clock, count, wait } from '../format';
import { Chart } from './chart';
import { DoingPanel } from './doing';

/** Shortest a row of the upcoming list may get before rows are left out. */
const MIN_ROW = 56;
/** How many of them there are between events, above what players are doing. */
const LATER_SHOWN = 3;
const ENTRANTS_SHOWN = 4;

type Shown = Pick<StreamState, 'live' | 'upcoming' | 'entrants' | 'arena' | 'board' | 'results' | 'pool'>;

/** Commands stand out from the words around them. */
function setWords(node: HTMLElement, text: string): void {
  if (node.textContent === text) return;
  node.replaceChildren(...text.split(/(![a-z]+)/).filter(Boolean).map((part) => (part.startsWith('!') ? el('span', 'ev-command', part) : part)));
}

/** Who won what, unless people can already join the next event. */
function resultsToShow({ results, arena, ...open }: Shown): EventResults | null {
  return results && (arena?.phase === 'won' || !openEvent(open)) ? results : null;
}

/** The top of the panel: a name, a number, and a line under each. */
export function headline(state: Shown): [title: string, value: string, note: string, until: string] {
  const { live, upcoming, arena, board } = state;
  if (board) return [board.name, board.value, board.note, board.until];
  if (arena) return battle(arena);
  const results = resultsToShow(state);
  if (results) return [results.event, 'Over', results.together ?? (results.team ? `${results.team.name} won` : results.medals.length ? `${results.medals[0].name} won` : 'Nobody scored'), ''];
  const next = upcoming[0];
  if (live) return [live.name, clock(live.endsIn), `Type ${live.command} to join in`, ''];
  if (typeof next?.joined === 'number') return [next.name, clock(next.startsIn), `Type ${next.command} to join in`, ''];
  return [next?.name ?? '', clock(next?.startsIn ?? 0), 'Coming up next', ''];
}

/** How many are left is in the graph. */
function battle({ name, phase, storm, round, winner }: ArenaState): [string, string, string, string] {
  if (phase === 'won') return [name, 'Over', winner ? `${winner} won` : '', ''];
  if (phase !== 'fight') return [name, '', 'Entries are closed', ''];
  if (round) return [name, round.fighting ? clock(round.seconds) : '', round.name, ''];
  if (!storm) return [name, '', 'Last one standing wins', ''];
  return [name, clock(storm.seconds), storm.closing ? 'The storm is closing in' : 'Storm closes in', ''];
}

const coins = (n: number) => `${count(n)} ${n === 1 ? 'coin' : 'coins'}`;

/** The graph that fills the panel while an event is on, and for a while afterwards. */
export function chartFor(state: Shown): EventChart | null {
  const { live, arena, board } = state;
  if (board) return board.chart;
  const results = resultsToShow(state);
  if (results) return prizes(results);
  if (arena) return { kind: 'ring', left: arena.left, of: arena.entered, label: arena.phase === 'fight' ? 'still standing' : 'fighters', names: arena.last };
  if (!live?.scores.length) return null;
  return { kind: 'bars', bars: live.scores.slice(0, MOST_BARS).map(({ name, player, share, score }) => ({ name, player, share, text: score })) };
}

function prizes({ team, medals }: EventResults): EventChart | null {
  if (team) return { kind: 'bars', bars: [{ name: team.people === 1 ? 'One winner' : `${count(team.people)} winners`, player: true, medal: 'gold', share: 1, text: team.people === 1 ? coins(team.coins) : `${coins(team.coins)} each` }] };
  const most = Math.max(1, ...medals.map((m) => m.coins));
  return medals.length ? { kind: 'bars', bars: medals.map((m) => ({ name: m.name, player: m.player, medal: m.medal, share: m.coins / most, text: coins(m.coins) })) } : null;
}

/** What those without a medal get: "Everyone else gets 10 to 60 coins". */
export function restOf(state: Shown): string {
  const results = state.board ? null : resultsToShow(state);
  if (!results?.brackets.length) return '';
  const all = results.brackets.map((b) => b.coins), least = Math.min(...all), most = Math.max(...all);
  return `${results.team || results.medals.length ? 'Everyone else' : 'Everyone'} gets ${least < most ? `${count(least)} to ` : ''}${coins(most)}`;
}

/** The event people can join right now: one they are gathering for, or the one under way. */
export function openEvent({ live, upcoming }: Pick<StreamState, 'live' | 'upcoming'>) {
  if (live) return live;
  const next = upcoming[0];
  return next && typeof next.joined === 'number' ? next : null;
}

/** The next event and the ones after it. While an event is on, one graph of how it stands. */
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
  private readonly pool = el('strong');
  private readonly prizes = el('div', 'ev-figure', this.pool, 'coins to win');
  private readonly joined = el('div', 'ev-joined', el('div', 'ev-figure', this.joinedNumber, 'joined'), this.prizes);
  private joinedShown = Infinity;
  private readonly chart = new Chart();
  /** What everybody else gets, under the medals. */
  private readonly rest = el('div', 'ev-rest');
  /** The latest people to enter. */
  private readonly entered = el('div', 'ev-entered');
  private readonly list = el('div', 'ev-list');
  private readonly doing = new DoingPanel();
  /** One line under the graph: which event comes after this one. */
  private readonly nextName = el('span', 'ev-name');
  private readonly nextWait = el('span', 'ev-wait');
  private readonly next = el('div', 'ev-row ev-next', el('span', 'ev-heading', 'Next'), this.nextName, this.nextWait);
  private enteredKey = '';
  private listKey = '';
  private waits: HTMLElement[] = [];

  constructor(root: HTMLElement) {
    root.append(this.head, this.joined, this.chart.root, this.rest, this.entered, this.list, this.doing.root, this.next);
  }

  update(state: Shown & Pick<StreamState, 'population'>): void {
    const { live, upcoming, arena, board } = state;
    const showsNext = !live && !resultsToShow(state);
    const next = showsNext ? upcoming[0] : undefined;
    const open = openEvent({ live, upcoming });
    const empty = showsNext && !next;
    this.head.hidden = empty;
    this.head.classList.toggle('is-live', open !== null);
    if (!empty) {
      const [title, value, note, until] = headline(state);
      setText(this.title, title);
      this.head.classList.toggle('is-bare', !value);
      setText(this.value, value);
      setWords(this.note, note);
      setText(this.until, until);
    }

    this.joined.hidden = typeof open?.joined !== 'number' || arena !== null || board !== null;
    this.showJoined(open?.joined ?? Infinity);
    setText(this.pool, count(state.pool ?? 0));
    this.prizes.hidden = !state.pool;

    const chart = chartFor(state), over = !board && resultsToShow(state) !== null;
    this.chart.update(chart);
    this.chart.root.classList.toggle('is-short', over);
    setText(this.rest, restOf(state));
    this.rest.hidden = !over || !this.rest.textContent;
    // The graph has the panel to itself while an event is on.
    this.list.hidden = chart !== null && !over;
    const after = this.list.hidden ? upcoming[0] : undefined;
    this.next.hidden = !after || after.startsIn <= 0;
    setText(this.nextName, after?.name ?? '');
    setText(this.nextWait, wait(after?.startsIn ?? 0));
    const idle = !chart && !live && !open;
    this.doing.root.hidden = !idle;
    if (idle) this.doing.update(state.population.doing);
    this.list.classList.toggle('is-short', idle);

    const entrants = chart || live ? [] : state.entrants.slice(0, ENTRANTS_SHOWN);
    this.entered.hidden = !entrants.length;
    const enteredKey = JSON.stringify(entrants.map((e) => [e.name, e.player]));
    if (enteredKey !== this.enteredKey) {
      this.enteredKey = enteredKey;
      this.entered.replaceChildren(el('span', 'ev-heading', 'Just entered'), ...entrants.map((e) => el('span', e.player ? 'ev-who is-player' : 'ev-who', e.name)));
    }

    const later = next ? upcoming.slice(1) : upcoming;
    const shown = later.slice(0, idle ? LATER_SHOWN : Math.floor(this.list.clientHeight / MIN_ROW));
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
