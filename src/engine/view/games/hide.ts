import * as THREE from 'three';
import type { HideFacts } from '../../games/hide/hide';
import { COUNT } from '../../games/hide/hide';
import type { GameView } from './index';

/** What floats over people's heads in hide and seek, as in a comic: the numbers being counted, a "!" for whoever is found, and sneezes. */

type Mark = HideFacts['marks'][number]['kind'] | 'number';
const LOOKS: Record<Mark, { color: string; size: number; lasts: number; words: string }> = {
  found: { color: '#ffd23f', size: 1.05, lasts: 1.9, words: '!' },
  sneeze: { color: '#ffffff', size: 0.62, lasts: 2, words: 'Achoo!' },
  close: { color: '#8fe3ff', size: 0.85, lasts: 1.6, words: '?' },
  number: { color: '#ffffff', size: 0.75, lasts: 1, words: '' },
};
/** A sneeze goes off this long after it begins. */
const DELAY: Partial<Record<Mark, number>> = { sneeze: 0.95, found: 0.15 };
const HIGH = 128;

export function hideView(): GameView {
  const object = new THREE.Group();
  const drawn = new Map<string, THREE.SpriteMaterial>();
  const pool: THREE.Sprite[] = [];

  /** Letters with a thick dark edge, so that they read against grass, walls and sky. */
  const material = (words: string, color: string) => {
    const known = drawn.get(words + color);
    if (known) return known;
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!;
    const font = `700 ${HIGH * 0.72}px 'Barlow Semi Condensed', 'Arial Narrow', Arial, sans-serif`;
    g.font = font;
    canvas.width = Math.ceil(g.measureText(words).width + HIGH * 0.36);
    canvas.height = HIGH;
    Object.assign(g, { font, textAlign: 'center', textBaseline: 'middle', lineJoin: 'round', lineWidth: HIGH * 0.16, strokeStyle: '#1c2233', fillStyle: color });
    g.strokeText(words, canvas.width / 2, HIGH * 0.54);
    g.fillText(words, canvas.width / 2, HIGH * 0.54);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false });
    m.userData.wide = canvas.width / HIGH;
    drawn.set(words + color, m);
    return m;
  };

  // Never seen, but it gets the shader ready.
  const first = new THREE.Sprite(material(' ', '#ffffff'));
  first.visible = false;
  object.add(first);

  return {
    object,
    update(_dt, time, game, people) {
      let used = 0;
      const show = (id: number, kind: Mark, age: number, words = LOOKS[kind].words) => {
        const { color, size, lasts } = LOOKS[kind], p = people[id];
        if (!p?.visible || age < 0 || age > lasts) return;
        const sprite = (pool[used] ??= new THREE.Sprite());
        if (!sprite.parent) object.add(sprite);
        used++;
        sprite.material = material(words, color);
        sprite.visible = true;
        // It pops up, a little too large at first, and shrinks away.
        const pop = Math.min(1, age / 0.14), s = size * (pop + 0.35 * Math.sin(pop * Math.PI)) * Math.min(1, (lasts - age) / 0.18);
        sprite.scale.set(s * sprite.material.userData.wide, s, 1);
        const low = p.pose === 'hide' || p.pose === 'box' || p.pose === 'sneeze' || p.pose === 'box-sneeze';
        sprite.position.set(p.x, p.y + (low ? 1.75 : 2.35) + age * 0.12, p.z);
      };
      if (game?.stage === 'playing') {
        const { seekers, marks } = game.facts as HideFacts, age = time - game.partAt;
        if (game.part === 'count' && age < COUNT) for (const id of seekers) show(id, 'number', age % 1, `${Math.floor(age) + 1}`);
        for (const m of marks) show(m.id, m.kind, time - m.at - (DELAY[m.kind] ?? 0));
      }
      for (const sprite of pool.slice(used)) sprite.visible = false;
    },
  };
}
