import { MEDALS, type ChartName, type EventChart } from '../../shared';
import { el, setText } from '../dom';
import { count } from '../format';

type Of<K extends EventChart['kind']> = Extract<EventChart, { kind: K }>;
/** One graph on the screen. It is made once and then only changes, so that everything in it can glide. */
interface Drawing<C> { root: HTMLElement; update(chart: C): void }

/** Up to this many people have a piece of the ring each. */
export const PIECES = 60;
const SVG = 'http://www.w3.org/2000/svg';
const MIDDLE = 170, RADIUS = 151, ROUND = 2 * Math.PI * RADIUS;
/** Between two pieces, along the ring. */
const GAP = 5;
/** Somebody left is never nothing on the ring. */
const SLIVER = 0.012;

const share = (n: number, of: number) => (of > 0 ? Math.min(1, Math.max(0, n / of)) : 0);
const percent = (n: number) => `${(Math.min(1, Math.max(0, n)) * 100).toFixed(1)}%`;

/** What has to stay the same for a graph to go on as it is. Otherwise a new one is drawn. */
export function shapeOf(chart: EventChart): string {
  if (chart.kind === 'ring') return chart.of <= PIECES ? `ring ${chart.of}` : 'ring';
  if (chart.kind === 'columns') return `columns ${chart.columns.map((c) => c.name).join()}`;
  return chart.kind === 'race' ? `race ${chart.front.length}` : `bars ${chart.bars.length}`;
}

/** The graph that fills the events panel while an event is on. */
export class Chart {
  readonly root = el('div', 'chart');
  private shape = '';
  private drawing: Drawing<EventChart> | null = null;

  update(chart: EventChart | null): void {
    this.root.hidden = !chart;
    const shape = chart ? shapeOf(chart) : '';
    if (shape !== this.shape) {
      this.shape = shape;
      this.drawing = chart && draw(chart);
      this.root.replaceChildren(...(this.drawing ? [this.drawing.root] : []));
    }
    if (chart) this.drawing!.update(chart);
  }
}

function draw(chart: EventChart): Drawing<EventChart> {
  return (chart.kind === 'ring' ? ring(chart) : chart.kind === 'columns' ? columns(chart) : chart.kind === 'race' ? race(chart) : bars(chart)) as Drawing<EventChart>;
}

function svg(tag: 'svg' | 'circle' | 'path', attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

function ring({ of }: Of<'ring'>): Drawing<Of<'ring'>> {
  const number = el('span', 'ch-count'), label = el('span', 'ch-label'), names = el('div', 'ch-names');
  const picture = svg('svg', { viewBox: `0 0 ${2 * MIDDLE} ${2 * MIDDLE}` });
  const show = of > 0 && of <= PIECES ? pieces(picture, of) : whole(picture);
  const root = el('div', 'ch-in is-ring', el('div', 'ch-dial', picture as unknown as Node, el('div', 'ch-middle', number, label)), names);
  let named = '';
  return {
    root,
    update(c) {
      setText(number, count(c.left));
      number.classList.toggle('is-long', c.left >= 1000);
      setText(label, c.label);
      show(c);
      const key = JSON.stringify(c.names);
      if (key === named) return;
      named = key;
      root.classList.toggle('has-names', c.names.length > 0);
      names.replaceChildren(...c.names.map(nameOf));
    },
  };
}

const nameOf = ({ name, player }: ChartName) => el('span', player ? 'ch-name is-player' : 'ch-name', name);

/** One ring that gets shorter. */
function whole(picture: SVGElement) {
  const circle = (className: string) => svg('circle', { class: className, cx: MIDDLE, cy: MIDDLE, r: RADIUS, 'stroke-dasharray': ROUND });
  const lost = circle('ch-lost'), left = circle('ch-left');
  picture.append(circle(''), lost, left);
  return (c: Of<'ring'>) => {
    const off = (ROUND * (1 - (c.left > 0 ? Math.max(SLIVER, share(c.left, c.of)) : 0))).toFixed(1);
    for (const part of [lost, left]) part.style.strokeDashoffset = off;
  };
}

/** A piece for everybody, which go out one after the other. */
function pieces(picture: SVGElement, of: number) {
  const gap = of > 1 ? GAP / RADIUS : 0.0001, each = (2 * Math.PI) / of;
  const at = (a: number) => `${(MIDDLE + RADIUS * Math.cos(a)).toFixed(2)} ${(MIDDLE + RADIUS * Math.sin(a)).toFixed(2)}`;
  const all = Array.from({ length: of }, (_, i) => {
    const from = i * each + gap / 2, to = (i + 1) * each - gap / 2;
    return svg('path', { class: 'ch-one is-in', d: `M${at(from)}A${RADIUS} ${RADIUS} 0 ${to - from > Math.PI ? 1 : 0} 1 ${at(to)}` });
  });
  picture.append(...all);
  return (c: Of<'ring'>) => all.forEach((piece, i) => {
    piece.classList.toggle('is-in', i < c.left);
    piece.classList.toggle('is-gone', i >= c.left);
  });
}

function columns({ columns: teams }: Of<'columns'>): Drawing<Of<'columns'>> {
  const parts = teams.map(({ name, color, of }) => {
    const value = el('span', 'ch-value'), fill = el('div', 'ch-fill', value), began = el('div', 'ch-began');
    began.hidden = of === undefined;
    fill.style.setProperty('--team', color);
    fill.style.height = '0%';
    return { value, fill, began, root: el('div', 'ch-column', el('div', 'ch-track', began, fill), el('span', 'ch-team', name)) };
  });
  return {
    root: el('div', 'ch-in is-columns', ...parts.map((p) => p.root)),
    update: (c) => c.columns.forEach(({ value, of }, i) => {
      const p = parts[i], out = of !== undefined && value === 0;
      p.fill.style.height = percent(share(value, c.full));
      if (of !== undefined) p.began.style.height = percent(share(of, c.full));
      setText(p.value, out ? 'Out' : count(value));
      p.root.classList.toggle('is-empty', out);
    }),
  };
}

/** In the pixels of the stage. */
const TRACK = { w: 404, h: 268, finish: 32, tile: 16 };

/** Drawn anew each time: people move a pixel or so between two updates. The first three have the colour of the medal they would get. */
function race({ front }: Of<'race'>): Drawing<Of<'race'>> {
  const canvas = el('canvas', 'ch-course'), pen = canvas.getContext('2d')!;
  // Twice as fine as the stage, for larger windows.
  Object.assign(canvas, { width: TRACK.w * 2, height: TRACK.h * 2 });
  const names = front.map(() => el('span', 'ch-name'));
  const colors = new Map<string, string>();
  const color = (name: string) => colors.get(name) ?? colors.set(name, getComputedStyle(canvas).getPropertyValue(name).trim()).get(name)!;
  return {
    root: el('div', 'ch-in is-race', canvas, el('div', 'ch-front', ...names.map((name, i) => el('div', 'ch-place', el('i', `ch-medal is-${MEDALS[i]}`), name)))),
    update(c) {
      c.front.forEach(({ name, player }, i) => {
        setText(names[i], name);
        names[i].classList.toggle('is-player', player);
      });
      pen.setTransform(2, 0, 0, 2, 0, 0);
      pen.fillStyle = color('--panel');
      pen.fillRect(0, 0, TRACK.w, TRACK.h);
      const line = TRACK.w - TRACK.finish, { tile } = TRACK;
      for (let x = 0; x * tile < TRACK.finish; x++) for (let y = 0; y * tile < TRACK.h; y++) {
        pen.fillStyle = color((x + y) % 2 ? '--ink' : '--paper');
        pen.fillRect(line + x * tile, y * tile, tile, tile);
      }
      const size = c.dots.length > 80 ? 6 : 8;
      // From the back, so that the leader is on top.
      for (let i = c.dots.length - 1; i >= 0; i--) {
        const [far, across] = c.dots[i], leads = i < c.front.length, r = leads ? 13 : size;
        pen.beginPath();
        pen.arc(16 + far * (line - 16), 18 + across * (TRACK.h - 36), r, 0, 2 * Math.PI);
        pen.fillStyle = color(leads ? `--${MEDALS[i]}` : '--mint');
        pen.fill();
        pen.lineWidth = leads ? 3 : 2;
        pen.strokeStyle = color('--ink');
        pen.stroke();
      }
    },
  };
}

function bars({ bars: rows }: Of<'bars'>): Drawing<Of<'bars'>> {
  const parts = rows.map(() => {
    const name = el('span', 'ch-who-name'), text = el('span', 'ch-text'), fill = el('div', 'ch-bar-fill');
    return { name, text, fill, root: el('div', 'ch-row', el('div', 'ch-who', name, text), el('div', 'ch-bar', fill)) };
  });
  return {
    root: el('div', 'ch-in is-bars', ...parts.map((p) => p.root)),
    update: (c) => c.bars.forEach(({ name, player, share, text, medal }, i) => {
      const p = parts[i];
      setText(p.name, name);
      setText(p.text, text);
      p.fill.style.width = percent(share);
      p.root.className = `ch-row${player ? ' is-player' : ''}${medal ? ` is-${medal}` : ''}`;
    }),
  };
}
