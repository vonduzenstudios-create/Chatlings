import type { Appearance } from '../../../src/shared';
import { LOOKS } from '../../../src/models/people/looks';
import type { CharacterView } from '../../shared/api';
import { lookPicture } from '../scene/thumbnails';
import { useModels } from '../scene/useModels';
import { isColor, LOOK_TABS, LOOK_WORDS, optionName } from '../words';

type Restyle = (part: keyof Appearance, value: string) => void;

/** Everything about them that is not an item. All of it is free, and open to everyone. */
export function Looks({ character: c, tab, onTab, onRestyle }: {
  character: CharacterView;
  tab: number;
  onTab: (tab: number) => void;
  onRestyle: Restyle;
}) {
  const { parts, hint } = LOOK_TABS[tab]!;
  return (
    <>
      <div class="slots" role="group" aria-label="What to change">
        {LOOK_TABS.map(({ name }, i) => (
          <button type="button" key={name} aria-pressed={i === tab} onClick={() => onTab(i)}>{name}</button>
        ))}
      </div>
      {hint && <p>{hint}</p>}
      {parts.map((part) => (
        <section key={part} class="look-part" aria-label={LOOK_WORDS[part]}>
          <h3>{LOOK_WORDS[part]}</h3>
          {isColor(part) ? <Colors part={part} look={c.appearance} onRestyle={onRestyle} /> : <Shapes part={part} look={c.appearance} onRestyle={onRestyle} />}
        </section>
      ))}
    </>
  );
}

interface Options { part: keyof Appearance; look: Appearance; onRestyle: Restyle }

function Colors({ part, look, onRestyle }: Options) {
  return (
    <div class="swatches">
      {LOOKS[part].map((value) => (
        <button type="button" key={value} class="swatch" style={{ background: value }} aria-label={optionName(part, value)} title={optionName(part, value)}
          aria-pressed={look[part] === value} onClick={() => look[part] !== value && onRestyle(part, value)} />
      ))}
    </div>
  );
}

function Shapes({ part, look, onRestyle }: Options) {
  useModels();
  const whole = part === 'body' || part === 'build' || part === 'height';
  return (
    <div class="items small">
      {LOOKS[part].map((value) => {
        const src = lookPicture({ ...look, [part]: value }, whole ? 'body' : 'head');
        return (
          <button type="button" key={value} class="item" aria-pressed={look[part] === value} onClick={() => look[part] !== value && onRestyle(part, value)}>
            <span class="picture">{src && <img src={src} alt="" width="96" height="96" />}</span>
            <span class="item-name">{optionName(part, value)}</span>
          </button>
        );
      })}
    </div>
  );
}
