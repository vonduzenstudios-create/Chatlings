import { useEffect, useState } from 'preact/hooks';
import { noGear, type Appearance, type Gear } from '../../../src/shared';
import type { Session } from '../../shared/api';
import { Portrait } from './Portrait';

const MODEL: Appearance = { skin: '#8a5a3c', hair: 'short', hairColor: '#a8632c', topColor: '#5a9c5c', legsColor: '#5b4636' };

const OUTFITS: Partial<Gear>[] = [
  { hat: 'rain-hat' },
  { hat: 'straw-hat', top: 'sailor-shirt' },
  { hat: 'captains-cap', top: 'long-coat' },
  { hat: 'party-hat', top: 'puffy-vest' },
  { hat: 'top-hat', top: 'long-coat' },
];

export function Welcome({ session, notice, signInUrl, onDemo }: {
  session: Session;
  notice: string;
  signInUrl: string;
  onDemo: (userId: string) => void;
}) {
  const [outfit, setOutfit] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setOutfit((n) => (n + 1) % OUTFITS.length), 2600);
    return () => clearInterval(timer);
  }, []);

  return (
    <main class="sky">
      <div class="wide hero hello">
        <Portrait
          look={{ id: 0, appearance: MODEL, gear: { ...noGear(), ...OUTFITS[outfit] }, tool: null, clip: 'idle', asleep: false, away: false }}
          label="A townsperson trying on different clothes"
        />
        <div class="intro welcome">
          <h1>You have someone living in this town</h1>
          <p class="lead">See what they are up to right now, change their clothes and check how their skills are coming along.</p>
          {notice && <p class="notice" role="alert">{notice}</p>}
          {session.demoPlayers ? (
            <div class="demo">
              <h2>Try the page as</h2>
              {session.demoPlayers.map((p) => (
                <button type="button" key={p.userId} onClick={() => onDemo(p.userId)}>
                  <strong>{p.name}</strong>
                  <span>{p.about}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <a class="button twitch" href={signInUrl}>Sign in with Twitch</a>
              <p>Twitch only tells us who you are. We cannot post, follow or read anything as you.</p>
            </>
          )}
          <p>
            No character yet? Type <code>!birth</code> in{' '}
            {session.channelUrl ? <a href={session.channelUrl}>the channel’s chat</a> : 'the channel’s chat'}.
          </p>
        </div>
      </div>
    </main>
  );
}
