import { COMMANDS, type CommandName } from '../shared';
import type { ChatMessage } from './message';
import type { PretendChat } from './pretend';

const SHOWN = 9;
const STYLE = `
.pretend{position:fixed;left:16px;top:16px;z-index:50;width:345px;background:#15241ff2;color:#f5efdf;border:1px solid #f5efdf33;border-radius:8px;font:14px/1.4 system-ui,sans-serif}
/* Below the health bars of a street fight. */
body:has(.brawl:not([hidden])) .pretend{top:18vh}
.pretend summary{padding:8px 12px;cursor:pointer;font-weight:600}
.pretend form{display:grid;gap:8px;padding:0 12px 12px}
.pretend ol{list-style:none;margin:0;padding:0;height:180px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end}
.pretend li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pretend li b{margin-right:6px}
.pretend div{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.pretend input,.pretend select,.pretend button{font:inherit;color:inherit;background:#0d1814;border:1px solid #f5efdf55;border-radius:5px;padding:4px 8px;min-width:0}
.pretend button{cursor:pointer;background:#2b463c}
.pretend button:hover{background:#3a5c4f}
.pretend :focus-visible{outline:2px solid #f2b84b;outline-offset:1px}
`;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]>, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  Object.assign<object, object>(element, props);
  element.append(...children);
  return element;
}

export interface PretendPanel {
  /** Who the box is typing as now. */
  viewer(): { userId: string; name: string };
  /** Adds a button to the box. */
  addButton(label: string, title: string, onClick: () => void): void;
}

/** A box for typing pretend chat over the stream screen. For testing only; needs a browser. */
export function mountPretendPanel(chat: PretendChat, crowd: number): PretendPanel {
  const log = make('ol', {});
  const name = make('input', { value: 'Matthew', maxLength: 25, ariaLabel: 'Chat as', size: 9 });
  const text = make('input', { placeholder: '!birth', maxLength: 500, ariaLabel: 'Message', autocomplete: 'off' });
  text.style.flex = '1';
  const commands = (Object.keys(COMMANDS) as CommandName[])
    .filter((c) => COMMANDS[c].ready)
    .map((c) => make('button', { type: 'button', title: COMMANDS[c].help, onclick: () => chat.say(name.value, `!${c}`) }, `!${c}`));
  const sizes = [...new Set([0, 10, 100, 1_000, 10_000, crowd])].sort((a, b) => a - b);
  const size = make('select', { ariaLabel: 'Pretend viewers', onchange: () => chat.setCrowd(Number(size.value)) },
    ...sizes.map((n) => make('option', { value: String(n), selected: n === crowd }, `${n.toLocaleString('en')} viewers`)));
  const rush = make('button', { type: 'button', title: 'Most of the crowd types this message in the next 45 seconds', onclick: () => chat.rush(text.value.trim() || '!fish') }, 'Crowd types it');

  const extras = make('div', {}, make('button', {}, 'Send'), size, rush);
  const form = make('form', {
    onsubmit: (event) => {
      event.preventDefault();
      chat.say(name.value, text.value);
      text.value = '';
    },
  }, log, make('div', {}, ...commands), make('div', {}, name, text), extras);
  document.head.append(make('style', {}, STYLE));
  document.body.append(make('details', { className: 'pretend', open: true }, make('summary', {}, 'Pretend chat'), form));

  let recent: ChatMessage[] = [];
  let stale = false;
  chat.onMessage = (message) => {
    recent.push(message);
    if (recent.length > SHOWN) recent.shift();
    if (stale) return;
    stale = true;
    // A big crowd sends hundreds of messages a second, so draw a few times a second at most.
    setTimeout(() => {
      stale = false;
      log.replaceChildren(...recent.map((m) => {
        const who = make('b', {}, m.name);
        if (m.color) who.style.color = m.color;
        return make('li', {}, who, m.text);
      }));
    }, 150);
  };
  return {
    viewer: () => chat.viewer(name.value),
    addButton: (label, title, onclick) => extras.append(make('button', { type: 'button', title, onclick }, label)),
  };
}
