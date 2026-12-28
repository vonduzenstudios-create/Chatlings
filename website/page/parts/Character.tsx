import { useState } from 'preact/hooks';
import { ITEMS, type ItemId, type Slot } from '../../../src/shared';
import type { CharacterView, Contact } from '../../shared/api';
import { awakeLine, born, doing, pastime, plural, USED_SLOTS } from '../words';
import { Becoming } from './Becoming';
import { Diary } from './Diary';
import { Portrait } from './Portrait';
import { Skills } from './Skills';
import { Wardrobe } from './Wardrobe';

const CONTACT = {
  lost: 'Lost touch with the town. Trying again…',
  closed: 'The town is closed right now. This is how it was at closing time.',
};

export function Character({ character: c, contact, note, onWear }: {
  character: CharacterView;
  contact: Contact;
  note: string;
  onWear: (slot: Slot, item: ItemId | null) => void;
}) {
  const [slot, setSlot] = useState<Slot>(USED_SLOTS[0]);
  // Choosing something to hold means putting the fishing rod down for a moment.
  const pose = slot === 'held' ? { clip: 'idle' as const, tool: null } : pastime(c);
  const wearing = USED_SLOTS.flatMap((s) => {
    const id = c.gear[s];
    return id ? [ITEMS[id].name] : [];
  });
  return (
    <main>
      <section class={c.asleep ? 'sky night' : 'sky'}>
        <div class="wide hero">
          <Portrait
            look={{ id: c.id, appearance: c.appearance, gear: c.gear, asleep: c.asleep, away: slot === 'back', ...pose }}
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
                <p>{contact === 'live' ? awakeLine(c) : CONTACT[contact]}</p>
              </div>
              {contact === 'live' && c.camera && <span class="on-air">On the {c.camera === 'main' ? 'main' : 'side'} camera now</span>}
            </div>
          </div>
          <Wardrobe character={c} slot={slot} onSlot={setSlot} note={note} onWear={onWear} />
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
