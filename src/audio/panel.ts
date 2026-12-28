import type { Sound } from './index';
import { DEFAULT_MIX, MIX_NAMES, type Mix } from './mix';

const STYLE = `
.mix{position:fixed;right:16px;top:16px;z-index:60;width:300px;padding:14px;background:#15241ff2;color:#f5efdf;border:1px solid #f5efdf33;border-radius:8px;font:14px/1.4 system-ui,sans-serif;display:grid;gap:12px}
.mix[hidden]{display:none}
.mix label{display:grid;grid-template-columns:1fr auto;gap:2px 8px}
.mix input{grid-column:1/-1;width:100%;margin:0;accent-color:#f2b84b}
.mix output{font-variant-numeric:tabular-nums}
.mix p{margin:0;opacity:.8}
.mix div{display:flex;flex-wrap:wrap;gap:6px}
.mix button{font:inherit;color:inherit;background:#2b463c;border:1px solid #f5efdf55;border-radius:5px;padding:4px 8px;cursor:pointer}
.mix button:hover{background:#3a5c4f}
.mix :focus-visible{outline:2px solid #f2b84b;outline-offset:1px}
`;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]>, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  Object.assign<object, object>(element, props);
  element.append(...children);
  return element;
}

/** Press V to open the volumes. They are kept on this computer; "Copy volumes" gives the text to paste into `mix.ts` for everyone. */
export function mountMixPanel(sound: Sound) {
  let panel: HTMLElement | null = null;

  const build = () => {
    const playing = make('p', {});
    const mute = make('button', { type: 'button' });
    const show = () => {
      playing.textContent = !sound.audible ? 'Click the page to start the sound.' : sound.title ? `Playing: ${sound.title}` : 'No music right now.';
      mute.textContent = sound.muted ? 'Sound on' : 'Mute';
    };
    mute.onclick = () => { sound.mute(); show(); };
    const sliders = (Object.keys(MIX_NAMES) as (keyof Mix)[]).map((key) => {
      const value = make('output', {}, `${sound.mix[key]}`);
      const slider = make('input', { type: 'range', min: '0', max: '100', value: `${sound.mix[key]}`, ariaLabel: MIX_NAMES[key] });
      slider.oninput = () => {
        value.textContent = slider.value;
        sound.setMix({ ...sound.mix, [key]: Number(slider.value) });
      };
      return make('label', {}, MIX_NAMES[key], value, slider);
    });
    const reset = make('button', { type: 'button', onclick: () => { sound.setMix({ ...DEFAULT_MIX }); reopen(); } }, 'Reset');
    const copy = make('button', { type: 'button' }, 'Copy volumes');
    copy.onclick = async () => {
      const text = JSON.stringify(sound.mix);
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = 'Copied';
      } catch {
        console.info(text);
        copy.textContent = 'Printed to the console';
      }
    };
    const box = make('section', { className: 'mix', ariaLabel: 'Volumes' }, playing, ...sliders, make('div', {}, mute, reset, copy, make('button', { type: 'button', onclick: close }, 'Done')));
    show();
    const timer = setInterval(() => (box.isConnected ? show() : clearInterval(timer)), 500);
    return box;
  };
  const open = () => document.body.append((panel = build()));
  const close = () => { panel?.remove(); panel = null; };
  const reopen = () => { close(); open(); };

  document.head.append(make('style', {}, STYLE));
  window.addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLElement && e.target.closest('input:not([type=range]), textarea, [contenteditable]');
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'v' || e.key === 'V') panel ? close() : open();
    else if (e.key === 'Escape') close();
  });
}
