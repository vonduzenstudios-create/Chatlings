import { chatForPage } from './chat/page';
import { Engine } from './engine';
import { createStreamUi } from './ui';

const { chat, say } = chatForPage();
const engine = new Engine(chat);
const ui = createStreamUi(document.querySelector<HTMLElement>('#app')!, engine);
void chat.start();

let last = performance.now();
function frame(now: number) {
  engine.tick(Math.min(0.1, (now - last) / 1000));
  last = now;
  ui.update(engine.state());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For trying things from the browser console: town.say('Dan', '!birth')
Object.assign(window, { town: { engine, say } });
