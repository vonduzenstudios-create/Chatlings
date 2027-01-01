import { el } from '../dom';

/** A thin strip that is always on screen, so a newcomer can tell how to join. */
export class JoinPanel {
  constructor(root: HTMLElement) {
    root.append(el('strong', '', 'New here? Type !birth'), ', then !fish');
  }
}
