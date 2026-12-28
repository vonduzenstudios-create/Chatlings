import { COMMANDS } from '../../shared';
import { el } from '../dom';
import { either } from '../format';

const EXAMPLES = 3;

/** Always on screen, so a newcomer can tell how to join. Lists only commands that work today. */
export class JoinPanel {
  constructor(root: HTMLElement) {
    const examples = Object.entries(COMMANDS)
      .filter(([name, c]) => c.ready && c.activity && name !== 'home')
      .slice(0, EXAMPLES)
      .map(([name]) => `!${name}`);
    root.append(el('span', 'join-title', 'New here? Type !birth'), el('span', 'join-note', `Then try ${either(examples)}`));
  }
}
