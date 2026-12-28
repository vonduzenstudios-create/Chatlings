import { ITEMS, type ItemId, type Slot } from '../../../src/shared';
import type { CharacterView } from '../../shared/api';
import { awakeLine, born, doing, plural, USED_SLOTS } from '../words';
import { Becoming } from './Becoming';
import { Diary } from './Diary';
import { Portrait } from './Portrait';
import { Skills } from './Skills';
import { Wardrobe } from './Wardrobe';

export function Character({ character: c, connected, note, onWear }: {
  character: CharacterView;
  connected: boolean;
  note: string;
  onWear: (slot: Slot, item: ItemId | null) => void;
}) {
  const wearing = USED_SLOTS.flatMap((slot) => {
    const id = c.gear[slot];
    return id ? [ITEMS[id].name] : [];
  });
  return (
    <main>
      <section class={c.asleep ? 'sky night' : 'sky'}>
        <div class="wide hero">
          <Portrait
            look={{ id: c.id, appearance: c.appearance, gear: c.gear, tool: c.activity === 'fish' && !c.asleep ? 'fishing-rod' : null, asleep: c.asleep }}
            label={`${c.name}, wearing ${wearing.length ? wearing.join(', ') : 'their own clothes'}`}
          />
          <div class="intro">
            <div>
              <h1>{c.name}</h1>
              <p class="lead">{born(c.age)}, {plural(c.coins, 'coin')} saved</p>
            </div>
            <div class="now">
              <div>
                <p class="now-title">{doing(c)}</p>
                <p>{connected ? awakeLine(c) : 'Lost touch with the town. Trying again…'}</p>
              </div>
              {connected && c.camera && <span class="on-air">On the {c.camera === 'main' ? 'main' : 'side'} camera now</span>}
            </div>
          </div>
          <Wardrobe character={c} note={note} onWear={onWear} />
        </div>
      </section>
      <Skills character={c} />
      <section class="meadow">
        <div class="wide pair">
          <Diary character={c} />
          <Becoming character={c} />
        </div>
      </section>
    </main>
  );
}
