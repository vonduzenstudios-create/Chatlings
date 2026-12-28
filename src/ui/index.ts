import type { StreamSource, StreamUi } from '../shared';
import { enableLayoutEditor } from './layoutEditor';
import { StreamScreen } from './screen';

/** The stream screen. Press L on the page to move and resize its panels. */
export function createStreamUi(root: HTMLElement, source: StreamSource): StreamUi {
  const screen = new StreamScreen(root, source);
  enableLayoutEditor(screen);
  return screen;
}
