import { FAITHS, FIGHT_STYLES } from '../../../src/shared';
import type { CharacterView } from '../../shared/api';
import { names, portrait, TRAITS } from '../words';

export function Becoming({ character: c }: { character: CharacterView }) {
  return (
    <div class="becoming">
      <h2>Who {c.name} is becoming</h2>
      <p>{portrait(c.temperament)}</p>
      <ul class="traits">
        {TRAITS.map(({ key, low, high }) => {
          const value = c.temperament[key];
          return (
            <li key={key}>
              <span class={value < 0 ? 'leaning' : ''}>{low}</span>
              <span class={value > 0 ? 'leaning' : ''}>{high}</span>
              <div class="scale" aria-hidden="true"><div style={{ left: `${(value + 100) / 2}%` }} /></div>
            </li>
          );
        })}
      </ul>
      <dl>
        {/* A town from before there were styles doesn't say. */}
        {FIGHT_STYLES[c.fights] && (
          <>
            <dt>Way of fighting</dt>
            <dd>{FIGHT_STYLES[c.fights].name}</dd>
          </>
        )}
        {/* Nor does one from before there were shrines. */}
        {c.faith !== undefined && (
          <>
            <dt>Faith</dt>
            <dd>{c.faith && FAITHS[c.faith.id] ? `${FAITHS[c.faith.id].title}, ${c.faith.prayers === 1 ? 'one prayer' : `${c.faith.prayers.toLocaleString('en')} prayers`}` : 'None yet. Type !pray helix, !pray duck or !pray cheese in chat'}</dd>
          </>
        )}
        <dt>Friends</dt>
        <dd>{names(c.friends) || 'None yet'}</dd>
        <dt>Rivals</dt>
        <dd>{names(c.rivals) || 'None yet'}</dd>
        {c.bestArenaFinish !== null && (
          <>
            <dt>Best in the arena</dt>
            <dd>{c.bestArenaFinish === 1 ? 'Won it' : `Number ${c.bestArenaFinish}`}</dd>
          </>
        )}
      </dl>
    </div>
  );
}
