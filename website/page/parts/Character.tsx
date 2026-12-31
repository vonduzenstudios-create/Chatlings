import { useState } from 'preact/hooks';
import { ITEMS, MAX_LEVEL, type Appearance, type ItemId, type Slot } from '../../../src/shared';
import type { CharacterView, Contact } from '../../shared/api';
import { awakeLine, born, doing, inBed, LOOK_TABS, number, packShown, pastime, USED_SLOTS, watching } from '../words';
import { Becoming } from './Becoming';
import { Diary } from './Diary';
import { Looks } from './Looks';
import { Mobs } from './Mobs';
import { Medals } from './Medals';
import { Portrait } from './Portrait';
import { Level, Skills } from './Skills';
import { Wardrobe } from './Wardrobe';

const CONTACT = {
  lost: 'Lost touch with the town. Trying again…',
  closed: 'The town is closed right now. This is how it was at closing time.',
};

export function Character({ character: c, contact, note, onWear, onRestyle, children }: {
  character: CharacterView;
  contact: Contact;
  note?: string;
  /** Left out when this is not the player's own character, and with it everything that changes one. */
  onWear?: (slot: Slot, item: ItemId | null) => void;
  onRestyle?: (part: keyof Appearance, value: string) => void;
  /** Goes under the clothes. */
  children?: preact.ComponentChildren;
}) {
  const [slot, setSlot] = useState<Slot>(USED_SLOTS[0]);
  /** Which shelf of looks is open. Null while choosing clothes. */
  const [lookTab, setLookTab] = useState<number | null>(null);
  const looks = lookTab === null ? null : LOOK_TABS[lookTab]!;
  // Choosing a look or something to hold means putting the fishing rod down for a moment.
  const pose = looks || slot === 'held' ? { clip: 'idle' as const, tool: null } : pastime(c);
  // The page may be newer than the town, which then says nothing about levels.
  const known = c.level !== undefined;
  const asleep = (c.asleep && !watching(c)) || inBed(c);
  const shown = { ...c.gear };
  for (const covering of looks?.off ?? []) shown[covering] = null;
  const wearing = USED_SLOTS.flatMap((s) => {
    const id = c.gear[s];
    return id ? [ITEMS[id].name] : [];
  });
  return (
    <main>
      <section class={asleep ? 'sky night' : 'sky'}>
        <div class="wide hero">
          <Portrait
            look={{ id: c.id, appearance: c.appearance, gear: shown, asleep, away: !looks && slot === 'back', close: looks?.close ?? false, pack: looks || slot === 'back' ? null : packShown(c), ...pose }}
            label={`${c.name}, wearing ${wearing.length ? wearing.join(', ') : 'their own clothes'}`}
          />
          <div class="intro">
            <div>
              <h1>{c.name}{known && <span class="badge" role="img" aria-label={`Level ${c.level}`}><Level value={c.level} /></span>}</h1>
              <p class="lead">{born(c.age)}</p>
              {known && (
                <div class="xp">
                  <div class="xp-track"><div style={{ width: `${c.level < MAX_LEVEL ? (c.xp.have / c.xp.need) * 100 : 100}%` }} /></div>
                  <span>{c.level < MAX_LEVEL ? `${number(c.xp.have)} of ${number(c.xp.need)} experience to level ${c.level + 1}` : 'The highest level there is'}</span>
                </div>
              )}
              <p class="purse">
                <span><strong>{number(c.coins)}</strong> {c.coins === 1 ? 'coin' : 'coins'} carried</span>
                <span><strong>{number(c.banked)}</strong> in the bank</span>
              </p>
              <Medals medals={c.medals} />
              {onWear && c.coins > 0 && <p>Carried coins can be lost in a street fight. Type <code>!bank</code> to put them away.</p>}
            </div>
            <div class="now">
              <div>
                <p class="now-title">{doing(c)}</p>
                <p>{contact === 'live' ? awakeLine(c, !!onWear) : CONTACT[contact]}</p>
              </div>
              {contact === 'live' && c.camera && <span class="on-air">On the {c.camera === 'main' ? 'main' : 'side'} camera now</span>}
            </div>
          </div>
          <section class="wardrobe" aria-label={onRestyle ? 'Clothes and looks' : 'Clothes'}>
            {onRestyle && (
              <div class="modes" role="group" aria-label="Clothes or looks">
                <button type="button" aria-pressed={!looks} onClick={() => setLookTab(null)}>Clothes</button>
                <button type="button" aria-pressed={!!looks} onClick={() => setLookTab((tab) => tab ?? 0)}>Looks</button>
              </div>
            )}
            {looks && onRestyle
              ? <Looks character={c} tab={lookTab!} onTab={setLookTab} onRestyle={onRestyle} />
              : <Wardrobe character={c} slot={slot} onSlot={setSlot} onWear={onWear} />}
            {onWear && (
              <p class="note" role="status">{note || (looks
                ? `${c.name} can look any way you like, and change as often as you like.`
                : `Whatever you pick, ${c.name} wears it in the town too.`)}</p>
            )}
            {children}
          </section>
        </div>
      </section>
      <Skills character={c} />
      <Mobs character={c} />
      <section class="meadow">
        <div class="wide pair">
          <Diary character={c} />
          <Becoming character={c} />
        </div>
      </section>
    </main>
  );
}
