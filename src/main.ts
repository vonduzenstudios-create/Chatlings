import { chatForPage } from './chat/page';
import { LocalTown, Show } from './engine';
import { createPlaceholderModels } from './engine/view/placeholder';
import { createStreamUi } from './ui';

/** The stream page: a town living inside it, filmed and laid out for the stream. */

const LONGEST_FRAME = 0.1;

const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:block';
document.body.prepend(canvas);

const { chat, say } = chatForPage();
const town = new LocalTown(chat);
const show = new Show(town.feed, canvas, await createPlaceholderModels());
const ui = createStreamUi(document.querySelector<HTMLElement>('#app')!, show);

/** One frame. `speed` makes the town live faster, for testing; the cameras keep to real time. */
function step(dt: number, speed = 1) {
  town.tick(dt * speed);
  show.update(dt, dt * speed);
  ui.update(show.state());
}

let last = performance.now();
let running = true;
const speed = Number(new URLSearchParams(location.search).get('speed')) || 1;
function frame(now: number) {
  const dt = Math.min(LONGEST_FRAME, (now - last) / 1000);
  last = now;
  if (running) {
    step(dt, speed);
    show.draw(ui);
  }
  requestAnimationFrame(frame);
}

void chat.start();
requestAnimationFrame(frame);

// For trying things from the browser console: town.say('Dan', '!birth')
Object.assign(window, { town: { town, show, ui, say, step, draw: () => show.draw(ui), pause: () => (running = false), play: () => (running = true) } });
