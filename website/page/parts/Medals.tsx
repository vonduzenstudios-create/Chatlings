import { MEDALS, type Medals as Won } from '../../../src/shared';
import { number } from '../words';

/** What they won in events, best first. Kinds they have none of are left out. */
export function Medals({ medals }: { medals: Won }) {
  const won = MEDALS.filter((m) => medals[m] > 0);
  if (!won.length) return null;
  return (
    <ul class="medals" aria-label="Medals from events">
      {won.map((m) => <li key={m}><i class={`medal ${m}`} aria-hidden="true" /><strong>{number(medals[m])}</strong> {m}</li>)}
    </ul>
  );
}
