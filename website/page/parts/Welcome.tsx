import { useEffect, useState } from 'preact/hooks';
import { noGear, type Appearance, type Gear } from '../../../src/shared';
import type { Session } from '../../shared/api';
import { Portrait } from './Portrait';

const MODEL: Appearance = {
  body: 'straight', build: 'medium', height: 'average', skin: '#8a5a3c', face: 'oval', eyes: 'bright', beard: 'none', glasses: 'none',
  hair: 'short', hairColor: '#a8632c', topColor: '#5a9c5c', legsColor: '#5b4636',
};

const OUTFITS: Partial<Gear>[] = [
  { hat: 'rain-hat' },
  { hat: 'straw-hat', top: 'sailor-shirt' },
  { hat: 'captains-cap', top: 'long-coat' },
  { hat: 'party-hat', top: 'puffy-vest' },
  { hat: 'top-hat', top: 'long-coat' },
];

export function Welcome({ session, notice, onSignIn, onDemo, onName }: {
  session: Session;
  notice: string;
  onSignIn: () => void;
  onDemo: (userId: string) => void;
  onName: (name: string) => void;
}) {
  const { signIn } = session;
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
          look={{ id: 0, appearance: MODEL, gear: { ...noGear(), ...OUTFITS[outfit] }, tool: null, clip: 'idle', asleep: false, away: false, close: false }}
          label="A townsperson trying on different clothes"
        />
        <div class="intro welcome">
          <h1>You have someone living in this town</h1>
          <p class="lead">See what they are up to right now, change their clothes and check how their skills are coming along.</p>
          {notice && <p class="notice" role="alert">{notice}</p>}
          {signIn.by === 'name' ? (
            <form
              class="by-name"
              onSubmit={(e) => {
                e.preventDefault();
                const name = String(new FormData(e.currentTarget).get('name')).trim();
                if (name) onName(name);
              }}
            >
              <label for="name">Your name in chat</label>
              <input id="name" name="name" maxLength={50} required autocomplete="off" spellcheck={false} />
              <button class="button">Open my character</button>
              <p>The town is running on this computer, so there is no Twitch sign-in here.</p>
            </form>
          ) : signIn.by === 'demo' ? (
            <div class="demo">
              <h2>Try the page as</h2>
              {signIn.players.map((p) => (
                <button type="button" key={p.userId} onClick={() => onDemo(p.userId)}>
                  <strong>{p.name}</strong>
                  <span>{p.about}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <button type="button" class="button twitch" onClick={onSignIn}>Sign in with Twitch</button>
              <p>Twitch gives us your name, your public profile and your email address. We cannot post, follow or read anything as you.</p>
            </>
          )}
          <p>
            No character yet? Type <code>!birth</code> in <ChatPlace session={session} />.
          </p>
        </div>
      </div>
    </main>
  );
}

/** "the channel’s chat", as a link where there is one. */
export function ChatPlace({ session: { signIn, channelUrl } }: { session: Session }) {
  if (signIn.by === 'game') return <>the chat box</>;
  return channelUrl ? <a href={channelUrl}>the channel’s chat</a> : <>the channel’s chat</>;
}
