import { useEffect, useRef, useState } from 'preact/hooks';
import type { Backend, CodeState } from '../backend/backend';

const SAYS: Record<CodeState, string> = {
  waiting: 'Everything opens by itself a few seconds later, and this browser remembers you.',
  closed: 'The town is closed right now, so nobody is reading chat. Wait until it opens, then type the code you see here.',
  lost: 'This page cannot reach the town right now. It keeps trying.',
  'too-many': 'Too many people are asking for a code right now. This page keeps trying.',
  'no-such-character': 'The town could not find this character. This page keeps trying.',
};

/** Lets the player of a character show that it is theirs, by typing a code in chat. */
export function Claim({ backend, name, channelUrl, onOpened }: { backend: Backend; name: string; channelUrl: string; onOpened: () => void }) {
  // Whoever left for the chat with a code finds it again when they come back.
  const [asking, setAsking] = useState(() => backend.hasCode(name));
  return asking ? (
    <Code backend={backend} name={name} channelUrl={channelUrl} onOpened={onOpened} />
  ) : (
    <div class="code">
      <h2>Are you {name}?</h2>
      <p>Then you can change these clothes and looks. Nobody else can.</p>
      <div><button type="button" class="button" onClick={() => setAsking(true)}>This is me</button></div>
    </div>
  );
}

function Code({ backend, name, channelUrl, onOpened }: { backend: Backend; name: string; channelUrl: string; onOpened: () => void }) {
  const [{ code, state }, setShown] = useState<{ code: string | null; state: CodeState }>({ code: null, state: 'waiting' });
  const [copied, setCopied] = useState('');
  const opened = useRef(onOpened);
  opened.current = onOpened;
  useEffect(() => backend.askCode(name, { onCode: (c, s) => setShown({ code: c, state: s }), onOpened: () => opened.current() }), [backend, name]);

  const text = code && `!sheet ${code}`;
  return (
    <div class="code">
      <h2>Type this in <a href={channelUrl} target="_blank" rel="noopener">the channel’s chat</a> as {name}</h2>
      <div class="code-line">
        <code>{text ?? '…'}</code>
        {text && (
          <button type="button" class="button" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(text), () => {})}>
            {copied === text ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>
      <p role="status">{SAYS[state]}</p>
      <p>Others in chat can see the code, but it does nothing for them. Never type a code that somebody else gives you: it would let them change your character.</p>
    </div>
  );
}
