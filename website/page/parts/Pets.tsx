import { useState } from 'preact/hooks';
import { giftText, GRADES, PET_KINDS, PETS, type PetKind } from '../../../src/shared';
import type { CharacterView } from '../../shared/api';
import { petPicture } from '../scene/thumbnails';
import { capital } from '../words';

/** The animals they won over, and which of them goes along. */
export function Pets({ character: c, note, onFollow }: { character: CharacterView; note: string; onFollow: (pet: PetKind | null) => void }) {
  /** The page has one note for everything, so it shows here only after a choice made here. */
  const [chose, setChose] = useState(false);
  const rank = (kind: PetKind) => GRADES.indexOf(PETS[kind].grade);
  const pets = [...c.pets].sort((a, b) => rank(b.kind) - rank(a.kind));
  const missing = PET_KINDS.length - pets.length;
  const choose = (kind: PetKind | null) => {
    if (c.follower === kind) return;
    setChose(true);
    onFollow(kind);
  };
  return (
    <section class="pets">
      <div class="wide">
        <div class="heading">
          <h2>Pets</h2>
          <span>{pets.length ? 'One at a time goes along and helps' : ''}</span>
        </div>
        {pets.length === 0 ? (
          <p>No pets yet. Type <code>!tame</code> to win over an animal in the meadow. It then follows {c.name} everywhere and helps a little.</p>
        ) : (
          <>
            <div class="items" role="group" aria-label="Which pet goes along">
              {pets.map(({ kind, name, look }) => {
                const info = PETS[kind], grade = info.grade.toLowerCase(), src = petPicture({ kind, look });
                return (
                  <button type="button" key={kind} class="item" aria-pressed={c.follower === kind} onClick={() => choose(kind)}>
                    <span class={`picture ${grade}`}>{src && <img src={src} alt="" width="128" height="128" />}</span>
                    <span class="item-name">{name}</span>
                    <span class={`grade ${grade}`}>{info.grade} {info.name}</span>
                    <span class="effect">{giftText(info)}</span>
                  </button>
                );
              })}
              <button type="button" class="item" aria-pressed={c.follower === null} onClick={() => choose(null)}>
                <span class="picture"><span class="nothing" /></span>
                <span class="item-name">Nobody</span>
                <span class="grade">{capital(c.name)} walks alone</span>
              </button>
              {missing > 0 && <p class="missing">{missing} more {missing === 1 ? 'kind' : 'kinds'} of animal to win over</p>}
            </div>
            <p class="note" role="status">{chose ? note : ''}</p>
          </>
        )}
      </div>
    </section>
  );
}
