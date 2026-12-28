import type { CameraInfo } from '../../shared';
import { el, setText } from '../dom';

const NAMES_SHOWN = 2;

/** Says where the second camera is and who is on it: "The pier: Jorm, Ana". */
export class AltLabelPanel {
  private readonly label = el('div', 'alt-label');

  constructor(root: HTMLElement) {
    root.append(this.label);
  }

  update(camera: CameraInfo): void {
    const text = altText(camera);
    this.label.hidden = !text;
    setText(this.label, text);
  }
}

/** Players are named before residents: they are the ones hoping to see themselves. */
export function altText({ place, tags }: CameraInfo): string {
  const names = [...tags.filter((t) => t.player), ...tags.filter((t) => !t.player)].slice(0, NAMES_SHOWN).map((t) => t.name);
  return [place, names.join(', ')].filter(Boolean).join(': ');
}
