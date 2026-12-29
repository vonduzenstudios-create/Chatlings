import { giftText, GRADES, MOB_FIGHTERS, MOB_KINDS, MOBS, type MobKind } from '../../../src/shared';
import type { CharacterView } from '../../shared/api';
import { mobPicture } from '../scene/thumbnails';

/** The animals they won over, each in its orb. */
export function Mobs({ character: c }: { character: CharacterView }) {
  const rank = (kind: MobKind) => GRADES.indexOf(MOBS[kind].grade);
  const mobs = [...c.mobs].sort((a, b) => rank(b.kind) - rank(a.kind));
  const missing = MOB_KINDS.length - mobs.length;
  return (
    <section class="mobs">
      <div class="wide">
        <div class="heading">
          <h2>Mobs</h2>
          <span>{mobs.length ? 'They live in orbs, and come out by themselves to help at work, to fight giant beasts and to battle other mobs' : ''}</span>
        </div>
        {mobs.length === 0 ? (
          <p>No mobs yet. Type <code>!tame</code> to win over an animal in the meadow. {c.name} then keeps it in an orb, and lets it out to help at work, to fight giant beasts and to battle other mobs.</p>
        ) : (
          <ul class="orbs">
            {mobs.map(({ kind, name, look }) => {
              const info = MOBS[kind], grade = info.grade.toLowerCase(), src = mobPicture({ kind, look });
              return (
                <li key={kind}>
                  <span class={`orb ${grade}`}>{src && <img src={src} alt="" width="128" height="128" />}</span>
                  <span class="item-name">{name}</span>
                  <span class={`grade ${grade}`}>{info.grade} {info.name}</span>
                  <span class="effect">{giftText(info)}</span>
                  <span class="effect">Best move in a mob battle: {MOB_FIGHTERS[kind].special.name}</span>
                </li>
              );
            })}
            {missing > 0 && <li class="missing">{missing} more {missing === 1 ? 'kind' : 'kinds'} of animal to win over</li>}
          </ul>
        )}
      </div>
    </section>
  );
}
