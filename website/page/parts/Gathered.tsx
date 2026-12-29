import type { CharacterView } from '../../shared/api';
import { gathered, toolLines } from '../words';

/** Their tools, and wood, ore and the like, a line for each kind they have some of. */
export function Gathered({ character }: { character: CharacterView }) {
  const kinds = gathered(character.materials);
  const tools = toolLines(character);
  if (kinds.length + tools.length === 0) return null;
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
