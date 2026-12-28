import type { StreamState } from '../../shared';
import { el, setText } from '../dom';

/** In a corner of the main camera: which season it is, and what the weather is doing. */
export class WeatherPanel {
  private readonly season = el('span', 'we-season');
  private readonly weather = el('span');
  private readonly card = el('div', 'we-card', this.season, this.weather);
  private shown = '';
  /** How much of the panel the card fills, so name tags can keep clear of it. */
  width = 0;

  constructor(root: HTMLElement) {
    root.append(this.card);
  }

  update({ season, weather }: Pick<StreamState, 'season' | 'weather'>): void {
    const key = `${season}\n${weather}`;
    if (key === this.shown) return;
    this.shown = key;
    this.card.hidden = !season;
    setText(this.season, season);
    setText(this.weather, weather);
    this.width = this.card.offsetWidth;
  }
}
