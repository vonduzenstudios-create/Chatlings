import { useEffect, useRef, useState } from 'preact/hooks';
import { MAX_SKILL } from '../../../src/shared';
import type { CharacterView } from '../../shared/api';
import { Gathered } from './Gathered';
import { commandFor, mealLine, minutesLeft, number, plural } from '../words';

export function Skills({ character: c }: { character: CharacterView }) {
  // Array sorting keeps equal levels in the town's own order.
  const sorted = [...c.skills].sort((a, b) => b.level - a.level);
  // A long column of zeros says nothing, so skills with nothing to show or suggest share one line.
  const untouched = (s: (typeof sorted)[number]) => s.level === 0 && s.progress === 0 && !commandFor(s.skill);
  const skills = sorted.filter((s) => !untouched(s));
  const rest = sorted.filter(untouched).map((s) => s.skill);
  return (
    <section class="skills">
      <div class="wide">
        <div class="heading">
          <h2>Skills</h2>
          <span>Every skill goes up to {number(MAX_SKILL)}</span>
        </div>
        <p class="meal">{mealLine(c) ?? <>Type <code>!eat</code> for a meal, to learn every skill faster for a while.</>}</p>
        <ul>
          {skills.map(({ skill, level, progress }) => {
            const left = minutesLeft(c, skill, level, progress);
            const command = commandFor(skill);
            return (
              <li key={skill} class={left === null ? '' : 'practicing'}>
                <div class="skill-line">
                  <span>{skill}</span>
                  <Level value={level} />
                </div>
                <div class="track"><div style={{ width: `${(level / MAX_SKILL) * 100}%` }} /></div>
                {left !== null && level < MAX_SKILL ? (
                  <div class="next">
                    <div class="next-track"><div style={{ width: `${progress * 100}%` }} /></div>
                    <span>{left < 1 ? 'Under a minute' : `About ${plural(Math.ceil(left), 'minute')}`} to {number(level + 1)}</span>
                  </div>
                ) : (
                  <p class="hint">{command && <>Type <code>{command}</code> to practice</>}</p>
                )}
              </li>
            );
          })}
        </ul>
        {rest.length > 0 && <p class="untouched"><strong>Not started:</strong> {rest.join(', ')}</p>}
        <Gathered character={c} />
      </div>
    </section>
  );
}

/** The number gives a small jump when it goes up while someone is watching. */
export function Level({ value }: { value: number }) {
  const before = useRef(value);
  const [rises, setRises] = useState(0);
  useEffect(() => {
    if (value > before.current) setRises((n) => n + 1);
    before.current = value;
  }, [value]);
  return <span key={rises} class={rises ? 'level rose' : 'level'}>{number(value)}</span>;
}
