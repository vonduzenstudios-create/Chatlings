import { useState } from 'preact/hooks';
import type { CharacterView } from '../../shared/api';
import { capital, foldCatches } from '../words';

const FIRST = 8;
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

export function Diary({ character: c }: { character: CharacterView }) {
  const [all, setAll] = useState(false);
  const now = Date.now();
  const today = new Date(now).toDateString();
  const entries = foldCatches(c.diary).map(({ ago, text }) => {
    const at = new Date(now - ago * 1000);
    const isToday = at.toDateString() === today;
    return { when: isToday ? clock.format(at) : day.format(at), isToday, text: `${capital(text)}.` };
  });
  const shown = all ? entries : entries.slice(0, FIRST);

  return (
    <div>
      <h2>{entries.length > 0 && entries.every((e) => e.isToday) ? 'Today so far' : 'Lately'}</h2>
      {entries.length === 0 && <p>Nothing worth writing down yet.</p>}
      <ol class="diary">
        {shown.map((e, i) => (
          <li key={entries.length - i}>
            <span class="when">{e.when}</span>
            <span>{e.text}</span>
          </li>
        ))}
      </ol>
      {entries.length > FIRST && (
        <button type="button" class="quiet dark" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${entries.length}`}</button>
      )}
    </div>
  );
}
