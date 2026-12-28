import type { StreamSource, StreamState, StreamUi } from '../shared';

/** The stream screen. A stand-in with two plain windows: the stream UI work replaces it. */
export function createStreamUi(root: HTMLElement, _source: StreamSource): StreamUi {
  root.innerHTML = `
    <div style="position:absolute;inset:0;display:grid;grid-template:1fr 48px/3fr 1fr;color:#f5efdf;font:14px sans-serif">
      <div data-main style="border:4px solid #15241f"></div>
      <div style="display:grid;grid-template-rows:auto 1fr;background:#15241f"><div data-alt style="aspect-ratio:16/9"></div><pre data-info style="padding:12px;white-space:pre-wrap"></pre></div>
      <div data-ticker style="grid-column:1/-1;background:#15241f;padding:12px"></div>
    </div>`;
  const get = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!;
  const info = get('info');
  return {
    mainView: get('main'),
    altView: get('alt'),
    update(s: StreamState) {
      info.textContent = `${s.main.place}\n${s.main.caption}\n\n${s.upcoming.map((e) => `${e.name} in ${Math.ceil(e.startsIn)}s`).join('\n')}`;
    },
  };
}
