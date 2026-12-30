import type { ArenaState, EventResults, GameBoard, Medal, StreamState } from '../../shared';
import { el, setText } from '../dom';
import { clock, count, wait } from '../format';

/** Shortest a row of the upcoming list may get before rows are left out. */
const MIN_ROW = 76;
const SCORES_SHOWN = 5;
/** During a battle the leaders share their space with the latest knockouts. */
const FIGHTERS_SHOWN = 3;
const KNOCKOUTS_SHOWN = 4;
const JUST_NOW = 3;

type Shown = Pick<StreamState, 'live' | 'upcoming' | 'entrants' | 'arena' | 'board' | 'results' | 'pool'>;
interface Row { rank?: string; medal?: Medal; who: string; player: boolean; what: string }
interface Block { heading: string; rows: Row[] }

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
  if (live) return [live.name, clock(live.endsIn), `Type ${live.command} to join in`, 'left'];
  if (typeof next?.joined === 'number') return [next.name, clock(next.startsIn), `Type ${next.command} to join in`, 'to start'];
  return [next?.name ?? '', clock(next?.startsIn ?? 0), 'Coming up next', ''];
}

function battle({ name, phase, left, storm, round, winner }: ArenaState): [string, string, string, string] {
  if (phase === 'won') return [name, 'Over', winner ? `${winner} won` : '', ''];
  if (phase === 'fight' && round) return [name, `${count(left)} left`, round.name, round.fighting ? clock(round.seconds) : ''];
  if (phase === 'fight' && !storm) return [name, `${count(left)} left`, 'Last one standing wins', ''];
  if (phase !== 'fight' || !storm) return [name, count(left), 'Entries are closed', 'fighters'];
  return [name, `${count(left)} left`, storm.closing ? 'The storm is closing in' : 'Storm closes in', clock(storm.seconds)];
}

/** Empty lists are left out. */
const boardBlocks = ({ blocks }: GameBoard): Block[] => blocks.filter((b) => b.rows.length)
  .map(({ heading, rows }) => ({ heading, rows: rows.map(({ rank, name, player, text }) => ({ rank, who: name, player, what: text })) }));

/** What fills the space between the headline and the later events. */
export function blocks(state: Shown): Block[] {
  const { live, entrants, arena, board } = state;
  if (board) return boardBlocks(board);
  const results = resultsToShow(state);
  if (results) return prizes(results);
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

const coins = (n: number) => `${count(n)} ${n === 1 ? 'coin' : 'coins'}`;

function prizes({ team, medals, brackets }: EventResults): Block[] {
  return [
    { heading: team?.name ?? '', rows: team ? [{ medal: 'gold' as const, who: team.people === 1 ? 'One winner' : `${count(team.people)} winners`, player: false, what: team.people === 1 ? coins(team.coins) : `${coins(team.coins)} each` }] : [] },
    { heading: 'Medals', rows: medals.map((m) => ({ medal: m.medal, who: m.name, player: m.player, what: coins(m.coins) })) },
    { heading: 'More prizes', rows: brackets.map(({ label, people, coins: n }) => ({ who: people === 1 ? label : `${label} (${count(people)})`, player: false, what: people === 1 ? coins(n) : `${coins(n)} each` })) },
  ].filter((b) => b.rows.length);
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
  private readonly pool = el('strong');
  private readonly joined = el('div', 'ev-joined', this.joinedNumber, 'joined', el('span', 'ev-pool', this.pool, el('span', '', 'in prizes')));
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
    const showsNext = !live && !resultsToShow(state);
    const next = showsNext ? upcoming[0] : undefined;
    const open = openEvent({ live, upcoming });
    const empty = showsNext && !next;
    this.head.hidden = empty;
    this.head.classList.toggle('is-live', open !== null);
    if (!empty) {
      const [title, value, note, until] = headline(state);
      setText(this.title, title);
      setText(this.value, value);
      setText(this.note, note);
      setText(this.until, until);
    }

    this.joined.hidden = typeof open?.joined !== 'number' || arena !== null || board !== null;
    this.showJoined(open?.joined ?? Infinity);
    setText(this.pool, coins(state.pool ?? 0));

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

function drawRow({ rank, medal, who, player, what }: Row): HTMLElement {
  const row = el('div', player ? 'ev-score is-player' : 'ev-score', el('span', 'ev-who', who), el('span', 'ev-what', what));
  if (medal) row.prepend(el('span', `ev-medal is-${medal}`));
  else if (rank) row.prepend(el('span', 'ev-rank', rank));
  else row.classList.add('is-unranked');
  return row;
}
