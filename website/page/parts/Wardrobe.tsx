import { GRADES, ITEMS, type ItemId, type Slot } from '../../../src/shared';
import type { CharacterView } from '../../shared/api';
import { thumbnail } from '../scene/thumbnails';
import { capital, itemsFor, SLOT_WORDS, USED_SLOTS } from '../words';

/** Everything they found to wear, one slot at a time. */
export function Wardrobe({ character: c, slot, onSlot, onWear }: {
  character: CharacterView;
  slot: Slot;
  onSlot: (slot: Slot) => void;
  onWear: (slot: Slot, item: ItemId | null) => void;
}) {
  const words = SLOT_WORDS[slot];
  const all = itemsFor(slot);
  const rank = (id: ItemId) => GRADES.indexOf(ITEMS[id].grade);
  const found = all.filter((id) => c.owned.includes(id)).sort((a, b) => rank(b) - rank(a));
  const missing = all.length - found.length;

  return (
    <>
      <div class="slots" role="group" aria-label="What to change">
        {USED_SLOTS.map((s) => (
          <button type="button" key={s} aria-pressed={s === slot} onClick={() => onSlot(s)}>{SLOT_WORDS[s].tab}</button>
        ))}
      </div>
      <div class="items">
        {[...found, null].map((id) => (
          <button type="button" key={id ?? 'own'} class="item" aria-pressed={c.gear[slot] === id} onClick={() => c.gear[slot] !== id && onWear(slot, id)}>
            <Picture slot={slot} id={id} character={c} />
            <span class="item-name">{id ? capital(ITEMS[id].name) : words.own}</span>
            <span class={`grade ${id ? ITEMS[id].grade.toLowerCase() : ''}`}>{id ? ITEMS[id].grade : 'Always theirs'}</span>
            {id && c.makers[id] && <span class="maker">Made by {c.makers[id]}</span>}
            {id && ITEMS[id].effect && <span class="effect">{ITEMS[id].effect}</span>}
          </button>
        ))}
        {missing > 0 && (
          <p class="missing">
            {missing} more {missing === 1 ? words.one : words.many} to find
          </p>
        )}
      </div>
    </>
  );
}

function Picture({ slot, id, character }: { slot: Slot; id: ItemId | null; character: CharacterView }) {
  const src = thumbnail(slot, id, character.appearance);
  return (
    <span class={`picture ${id ? ITEMS[id].grade.toLowerCase() : ''}`}>
      {src && <img src={src} alt="" width="96" height="96" />}
      {!src && !id && <span class="nothing" />}
    </span>
  );
}
