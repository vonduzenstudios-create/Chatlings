import type { StreamState } from '../../shared';
import { el, setText } from '../dom';
import { count } from '../format';

/** Something is missing when the other material is this much further ahead. */
const BEHIND = 0.15;
const SVG = 'http://www.w3.org/2000/svg';

/** What the project is short of, if it waits for that. */
export function missing({ wood, stone }: NonNullable<StreamState['project']>): string {
  return wood - stone > BEHIND ? 'Needs stone' : stone - wood > BEHIND ? 'Needs logs' : '';
}

/** From 6:00 to 20:00, like the daylight of the world. */
export const isDay = (dayTime: number) => dayTime >= 0.25 && dayTime < 20 / 24;

/** In the colour of the text around it, and as tall. */
function icon(className: string, path: string): SVGElement {
  const picture = document.createElementNS(SVG, 'svg'), shape = document.createElementNS(SVG, 'path');
  picture.setAttribute('viewBox', '0 0 24 24');
  picture.setAttribute('class', `st-icon ${className}`);
  shape.setAttribute('d', path);
  picture.append(shape);
  return picture;
}

const ray = (i: number) => {
  const a = (i * Math.PI) / 4, at = (r: number) => `${(12 + r * Math.cos(a)).toFixed(1)} ${(12 + r * Math.sin(a)).toFixed(1)}`;
  return `M${at(8)}L${at(11)}`;
};
const SUN = `M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10Z${[0, 1, 2, 3, 4, 5, 6, 7].map(ray).join('')}`;
const MOON = 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z';
const PERSON = 'M12 3a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9ZM3.5 21c0-4.5 3.5-7 8.5-7s8.5 2.5 8.5 7Z';

/** One line in the top corner of the main camera: the season and the weather, how many play, and what the town is building together. */
export class StatusPanel {
  private readonly sun = icon('is-sun', SUN);
  private readonly moon = icon('is-moon', MOON);
  private readonly season = el('strong');
  private readonly weather = el('span');
  private readonly players = el('strong');
  private readonly playing = el('div', 'st-part', icon('', PERSON) as unknown as Node, this.players, 'playing');
  private readonly name = el('strong', 'st-name');
  private readonly fill = el('div', 'st-fill');
  private readonly share = el('strong');
  private readonly missing = el('span');
  private readonly project = el('div', 'st-part', this.name, el('div', 'st-bar', this.fill), this.share, this.missing, el('span', 'st-command', '!build'));
  private readonly card = el('div', 'st-card',
    el('div', 'st-part', this.sun as unknown as Node, this.moon as unknown as Node, this.season, this.weather), this.playing, this.project);
  private shown = '';
  /** How much of the main camera the card covers, so name tags can keep clear of it. */
  size: { w: number; h: number } | null = null;

  constructor(root: HTMLElement) {
    root.append(this.card);
  }

  update({ season, weather, dayTime, population, project, live }: Pick<StreamState, 'season' | 'weather' | 'dayTime' | 'population' | 'project' | 'live'>): void {
    const day = isDay(dayTime), playing = population.players - population.asleep;
    // While an event is on, there is only one thing to do.
    const building = live ? null : project, percent = building ? Math.floor(building.share * 100) : 0;
    const key = [season, weather, day, playing, building && `${building.title}|${percent}|${missing(building)}`].join('\n');
    if (key === this.shown) return;
    this.shown = key;
    this.card.hidden = !season;
    this.sun.toggleAttribute('hidden', !day);
    this.moon.toggleAttribute('hidden', day);
    setText(this.season, season);
    setText(this.weather, weather);
    this.playing.hidden = playing < 1;
    setText(this.players, count(playing));
    this.project.hidden = !building;
    if (building) {
      setText(this.name, building.title);
      setText(this.share, `${percent}%`);
      setText(this.missing, missing(building));
      this.missing.hidden = !this.missing.textContent;
      this.fill.style.transform = `scaleX(${building.share})`;
    }
    this.size = season ? { w: this.card.offsetWidth, h: this.card.offsetHeight } : null;
  }
}
