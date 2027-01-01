import { MOST_DOING, type CommandName, type StreamState } from '../../shared';
import { el, setText } from '../dom';
import { count } from '../format';

/** Fills the rows that are left over, so that newcomers always see something to try. */
const IDEAS: CommandName[] = ['fish', 'train', 'work', 'mine', 'chop'];

/** What players are doing, and then a few things that nobody is doing yet. */
export function rowsFor(doing: StreamState['population']['doing']): StreamState['population']['doing'] {
  const ideas = IDEAS.filter((command) => !doing.some((d) => d.command === command)).map((command) => ({ command, people: 0 }));
  return [...doing, ...ideas].slice(0, MOST_DOING);
}

/** Between events: how many players are at what, by the command that sends them there. */
export class DoingPanel {
  private readonly heading = el('span', 'ev-heading');
  private readonly rows = Array.from({ length: MOST_DOING }, () => {
    const command = el('span', 'do-command'), fill = el('div', 'ch-bar-fill'), people = el('span', 'do-people');
    return { command, fill, people, root: el('div', 'do-row', command, el('div', 'ch-bar', fill), people) };
  });
  readonly root = el('div', 'ev-doing', this.heading, ...this.rows.map((r) => r.root));

  update(doing: StreamState['population']['doing']): void {
    const rows = rowsFor(doing), most = Math.max(1, rows[0].people);
    setText(this.heading, rows[0].people ? 'What players are doing' : 'Things to do');
    this.rows.forEach(({ command, fill, people }, i) => {
      setText(command, `!${rows[i].command}`);
      fill.style.width = `${((rows[i].people / most) * 100).toFixed(1)}%`;
      setText(people, rows[i].people ? count(rows[i].people) : '');
    });
  }
}
