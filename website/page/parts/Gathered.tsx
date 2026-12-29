import type { CharacterView } from '../../shared/api';
import { gathered, packLine } from '../words';

/** Wood, ore and the like, a line for each kind they have some of. */
export function Gathered({ character }: { character: CharacterView }) {
  const kinds = gathered(character.materials);
  const pack = packLine(character);
  if (kinds.length === 0 && !pack) return null;
  return (
    <div class="gathered">
      <h2>Gathered</h2>
      <dl>
        {kinds.map(({ kind, amounts }) => (
          <>
            <dt>{kind}</dt>
            <dd>{amounts.join(', ')}</dd>
          </>
        ))}
        {pack && <><dt>Trade pack</dt><dd>{pack}</dd></>}
      </dl>
    </div>
  );
}
