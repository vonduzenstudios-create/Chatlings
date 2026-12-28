import { PretendChat } from './chat/pretend';
import { Engine } from './engine';
import { createStreamUi } from './ui';

const chat = new PretendChat();
const engine = new Engine(chat);
const ui = createStreamUi(document.querySelector<HTMLElement>('#app')!, engine);

let last = performance.now();
function frame(now: number) {
  engine.tick(Math.min(0.1, (now - last) / 1000));
  last = now;
  ui.update(engine.state());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For trying things from the browser console: town.say('Dan', '!birth')
Object.assign(window, { town: { engine, say: (name: string, text: string) => chat.say(name, text) } });
