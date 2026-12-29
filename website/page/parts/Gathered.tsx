import type { CharacterView } from '../../shared/api';
import { gathered, packLine, toolLines } from '../words';

/** Their tools, and wood, ore and the like, a line for each kind they have some of. */
export function Gathered({ character }: { character: CharacterView }) {
  const kinds = gathered(character.materials);
  const pack = packLine(character);
  const tools = toolLines(character);
  if (kinds.length + tools.length === 0 && !pack) return null;
  return (
    <div class="gathered">
      <h2>{kinds.length ? 'Gathered' : 'Tools'}</h2>
      <dl>
        {kinds.map(({ kind, amounts }) => (
          <>
            <dt>{kind}</dt>
            <dd>{amounts.join(', ')}</dd>
          </>
        ))}
        {pack && <><dt>Trade pack</dt><dd>{pack}</dd></>}
        {tools.length > 0 && (
          <>
            <dt>Tools</dt>
            <dd>{tools.map(({ name, does }) => `${name} (${does})`).join(', ')}</dd>
          </>
        )}
      </dl>
    </div>
  );
}
