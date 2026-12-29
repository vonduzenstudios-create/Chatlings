import type { StreamState } from '../../shared';
import { el, setText } from '../dom';

/** Something is missing when the other material is this much further ahead. */
const BEHIND = 0.15;

/** What the project needs most, or how many are at work on it. */
export function projectNote({ wood, stone, builders }: NonNullable<StreamState['project']>): string {
  if (wood - stone > BEHIND) return 'Needs stone';
  if (stone - wood > BEHIND) return 'Needs logs';
  return builders > 0 ? `${builders.toLocaleString('en')} at work` : 'Needs builders';
}

/** In a corner of the main camera, under the weather: what the town is building together, and how far it is. */
export class ProjectPanel {
  private readonly name = el('span', 'pr-name');
  private readonly share = el('span', 'pr-share');
  private readonly fill = el('div', 'pr-fill');
  private readonly note = el('span');
  private readonly card = el('div', 'pr-card',
    el('div', 'pr-row', this.name, this.share),
    el('div', 'pr-bar', this.fill),
    el('div', 'pr-row pr-note', el('span', '', 'Type !build to help'), this.note));
  /** How much of the main camera the card covers, so name tags can keep clear of it. */
  size: { w: number; h: number } | null = null;
  private shown = '';

  constructor(root: HTMLElement) {
    root.append(this.card);
  }

  update({ project, live }: Pick<StreamState, 'project' | 'live'>): void {
    // While an event is on, there is only one thing to do.
    const visible = project !== null && live === null;
    const percent = project ? Math.floor(project.share * 100) : 0;
    const key = visible ? `${project.title}|${percent}|${projectNote(project)}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.card.hidden = !visible;
    this.size = null;
    if (!visible) return;
    setText(this.name, project.title);
    setText(this.share, `${percent}%`);
    setText(this.note, projectNote(project));
    this.fill.style.transform = `scaleX(${project.share})`;
    this.size = { w: this.card.offsetWidth, h: this.card.offsetHeight };
  }
}
