import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ADMIN_SPEEDS, COMMANDS, GRADES, ITEMS, MAX_LEVEL, MAX_SKILL, MAX_TESTERS, PLACE_NAMES, SKILLS, type AdminOrder, type AdminState, type CommandName, type ItemId, type PlaceId, type Skill } from '../../../src/shared';
import { SEASONS, WEATHER_KINDS } from '../../../src/engine/sim/climate';
import type { Contact, Desk } from './desk';

/** How long to wait for word from the town before saying that there was none. */
const PATIENCE = 20_000;

type Give = (order: AdminOrder) => void;

export function Admin({ desk, onClose }: { desk: Desk; onClose?: () => void }) {
  const [contact, setContact] = useState<Contact>({ is: 'waiting' });
  /** The last state, for as long as a connection is lost. */
  const last = useRef<AdminState | null>(null);
  if (contact.is === 'live') last.current = contact.state;
  const state = contact.is === 'live' ? contact.state : contact.is === 'lost' ? last.current : null;
  const [news, setNews] = useState<{ after: number; problem?: string } | null>(null);

  useEffect(() => desk.watch(setContact), [desk]);

  const latest = state?.log[0];
  const waiting = news && !news.problem && (latest?.n ?? 0) <= news.after;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setNews((n) => n && { ...n, problem: 'No word from the town yet. Check what is on before you try again.' }), PATIENCE);
    return () => clearTimeout(timer);
  }, [news, waiting]);

  const give: Give = (order) => {
    setNews({ after: last.current?.log[0]?.n ?? 0 });
    desk.order(order).catch((error: Error) => setNews({ after: 0, problem: error.message }));
  };

  const said = news?.problem ? { ok: false, text: news.problem } : waiting ? { ok: true, text: 'Sent. Waiting for the town…' } : latest;
  return (
    <>
      <header class="bar">
        <span class="brand">Chatlings admin</span>
        <div class="who">
          {state && desk.signOut && <button class="quiet" onClick={() => void desk.signOut!()}>Sign out</button>}
          {onClose && <button class="quiet" onClick={onClose}>Close</button>}
        </div>
      </header>
      {state ? (
        <main class="desk">
          {contact.is === 'lost' && <p class="notice bad" role="status">No connection to the town right now. Still trying.</p>}
          {state.live && <p class="notice">This is the real town. Everyone watching the stream sees what you do here.</p>}
          <Now state={state} give={give} />
          <Events state={state} give={give} />
          <div class="stack">
            <Testers state={state} give={give} />
            <World state={state} give={give} />
          </div>
          <Someone state={state} give={give} />
          <Camera state={state} give={give} />
          <History state={state} />
        </main>
      ) : <Door contact={contact} desk={desk} />}
      {state && said && <p class={`said ${said.ok ? '' : 'bad'}`} role="status">{said.text}</p>}
    </>
  );
}

/** What there is to see before the town is. */
function Door({ contact, desk }: { contact: Contact; desk: Desk }) {
  const signIn = (label: string) => desk.signIn && <button class="button twitch" onClick={() => void desk.signIn!()}>{label}</button>;
  switch (contact.is) {
    case 'signed-out': return <main class="message"><h1>Sign in to run the town</h1><p>Use the Twitch account that owns the channel. No other account gets in.</p>{signIn('Sign in with Twitch')}</main>;
    case 'not-owner': return (
      <main class="message">
        <h1>This account can’t run the town</h1>
        <p>You are signed in as {contact.name}. Sign out, switch to the channel’s own account on Twitch, and sign in here again. If this is the channel’s account, the town has to be started once first.</p>
        <button class="button" onClick={() => void desk.signOut!()}>Sign out</button>
      </main>
    );
    case 'closed': return <main class="message"><h1>The town is not running</h1><p>This page opens by itself as soon as it is.</p></main>;
    case 'lost': return <main class="message"><h1>No connection to the town</h1><p>Still trying.</p></main>;
    default: return <main class="message"><h1>Looking for the town</h1><p>This can take about ten seconds.</p></main>;
  }
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const many = (n: number) => n.toLocaleString('en');
const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

function Part({ title, note, wide, children }: { title: string; note?: ComponentChildren; wide?: boolean; children: ComponentChildren }) {
  return <section class={`part ${wide ? 'whole' : ''}`}><h2>{title}</h2>{note && <p class="hint">{note}</p>}{children}</section>;
}

function Now({ state, give }: { state: AdminState; give: Give }) {
  const { event, people, testers, upcoming, hour, racing } = state;
  const next = upcoming[0];
  return (
    <section class="status whole">
      <div class="headline">
        <h1>{event ? event.name : 'No event on'}</h1>
        <p>
          {!event ? (state.next ? `${state.next} is about to open.` : state.held ? 'Events wait until you start them.' : next && `${next.name} is next, and starts in ${clock(next.seconds)}.`)
            : event.stage === 'gathering' ? `Starts in ${clock(event.seconds ?? 0)}. ${many(event.joined)} joined.`
            : event.stage === 'won' ? 'It is over. The winner is on camera.'
            : `${many(event.joined)} joined.${event.seconds === null ? '' : ` Ends in ${clock(event.seconds)}.`}`}
          {event && state.next && ` ${state.next} comes next.`}
        </p>
        <div class="row">
          <button class="button" disabled={event?.stage !== 'gathering' || (event.seconds ?? 0) < 8 || !!racing} onClick={() => give({ do: 'skip' })}>{racing === 'start' ? 'Skipping…' : 'Skip countdown'}</button>
          <button class="button" disabled={!event || event.stage === 'won' || racing === 'end'} onClick={() => give({ do: 'stop' })}>{racing === 'end' ? 'Ending…' : 'End event'}</button>
        </div>
      </div>
      <dl class="facts">
        <div><dt>Players awake</dt><dd>{many(people.awake)} <small>of {many(people.players)}</small></dd></div>
        <div><dt>Test players</dt><dd>{many(testers.here)}{testers.coming > 0 && <small> +{many(testers.coming)}</small>}</dd></div>
        <div><dt>Residents</dt><dd>{many(people.residents)}</dd></div>
        <div><dt>In town</dt><dd>{clock(hour * 60)} <small>{state.season}, {state.weather}</small></dd></div>
        <div><dt>Speed</dt><dd>{racing ? 'Racing' : `${state.speed}×`}</dd></div>
      </dl>
    </section>
  );
}

function Events({ state, give }: { state: AdminState; give: Give }) {
  return (
    <Part title="Start an event" wide note="People gather right away. If something else is on, that ends first.">
      <div class="grid">
        {state.events.map(({ id, name, command }) => (
          <button key={id} class="choice" aria-pressed={state.event?.id === id} onClick={() => give({ do: 'event', id })}>{name}<small>{command}</small></button>
        ))}
      </div>
      <Switch on={!state.held} onChange={(on) => give({ do: 'hold', on: !on })}>Events also start by themselves</Switch>
    </Part>
  );
}

const COMMAND_LIST = (Object.keys(COMMANDS) as CommandName[]).filter((c) => COMMANDS[c].ready && COMMANDS[c].activity);

function Testers({ state: { testers }, give }: { state: AdminState; give: Give }) {
  const [count, setCount] = useState('50');
  const [command, setCommand] = useState<CommandName>('fish');
  const n = Number(count), fine = Number.isInteger(n) && n >= 1 && n <= MAX_TESTERS;
  return (
    <Part title="Test players" note="They act like real players and their names start with “Test”. They are never saved, so a restart removes them too.">
      <form class="row" onSubmit={(e) => { e.preventDefault(); if (fine) give({ do: 'add-testers', count: n }); }}>
        <Field label="How many"><input type="number" min={1} max={MAX_TESTERS} value={count} onInput={(e) => setCount(e.currentTarget.value)} /></Field>
        <button class="button" disabled={!fine}>Add</button>
        <button class="button plain" type="button" disabled={!testers.here && !testers.coming} onClick={() => give({ do: 'remove-testers' })}>Remove all</button>
      </form>
      {testers.leaving > 0 && <p class="hint">{many(testers.leaving)} still leaving.</p>}
      <Switch on={testers.join} onChange={(on) => give({ do: 'testers-join', on })}>They enter every event</Switch>
      <div class="row">
        <Field label="Send them all to"><CommandSelect value={command} onChange={setCommand} /></Field>
        <button class="button" disabled={!testers.here} onClick={() => give({ do: 'testers-do', command })}>Send</button>
      </div>
    </Part>
  );
}

const ITEM_LIST = GRADES.map((grade) => ({ grade, items: (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].grade === grade).sort((a, b) => ITEMS[a].name.localeCompare(ITEMS[b].name)) }));

function Someone({ state, give }: { state: AdminState; give: Give }) {
  const [who, setWho] = useState('');
  const [command, setCommand] = useState<CommandName>('fish');
  const [item, setItem] = useState<ItemId>(ITEM_LIST.at(-1)!.items[0]);
  const [coins, setCoins] = useState('100');
  const [skill, setSkill] = useState<Skill>(SKILLS[0]);
  const [points, setPoints] = useState('100');
  const [level, setLevel] = useState('10');
  /** The order that waits for a second click, because it changes a real player for good. */
  const [asked, setAsked] = useState<string | null>(null);
  const name = who.trim().replace(/^@/, '').toLowerCase();
  const found = state.names.find((c) => c.name.toLowerCase() === name);

  const act = (key: string, label: string, order: AdminOrder | false, lasting = true) => {
    const ask = lasting && !!found && !found.tester;
    return (
      <button type="button" class={`button ${asked === key ? 'sure' : ''}`} disabled={!name || !order} onBlur={() => setAsked(null)}
        onClick={() => {
          if (ask && asked !== key) return setAsked(key);
          setAsked(null);
          if (order) give(order);
        }}>{asked === key ? 'Really?' : label}</button>
    );
  };
  const whole = (text: string, least: number, most: number) => (text.trim() !== '' && Number.isInteger(Number(text)) && Number(text) >= least && Number(text) <= most ? Number(text) : null);
  const [c, p, l] = [whole(coins, 1, 1_000_000), whole(points, 0, MAX_SKILL), whole(level, 1, MAX_LEVEL)];
  return (
    <Part title="One character" note="Anybody in town: a player, a test player or a resident. Real players keep what you give them, so that asks twice.">
      <Field label="Name">
        <input list="names" value={who} autoComplete="off" spellcheck={false} onInput={(e) => { setWho(e.currentTarget.value); setAsked(null); }} />
      </Field>
      <datalist id="names">{state.names.map((x) => <option key={x.name} value={x.name} />)}</datalist>
      {found && <p class="hint">Level {found.level}, {found.doing}.</p>}
      <div class="row"><Field label="Send them to"><CommandSelect value={command} onChange={setCommand} /></Field>{act('command', 'Send', { do: 'command', who, command }, false)}</div>
      <div class="row">
        <Field label="Give an item">
          <select value={item} onChange={(e) => setItem(e.currentTarget.value as ItemId)}>
            {ITEM_LIST.map(({ grade, items }) => <optgroup key={grade} label={grade}>{items.map((id) => <option key={id} value={id}>{capital(ITEMS[id].name)}</option>)}</optgroup>)}
          </select>
        </Field>
        {act('item', 'Give', { do: 'item', who, item })}
      </div>
      <div class="row"><Field label="Give coins"><input type="number" min={1} value={coins} onInput={(e) => setCoins(e.currentTarget.value)} /></Field>{act('coins', 'Give', c !== null && { do: 'coins', who, count: c })}</div>
      <div class="row"><Field label="Set level"><input type="number" min={1} max={MAX_LEVEL} value={level} onInput={(e) => setLevel(e.currentTarget.value)} /></Field>{act('level', 'Set', l !== null && { do: 'level', who, level: l })}</div>
      <div class="row">
        <Field label="Set skill"><select value={skill} onChange={(e) => setSkill(e.currentTarget.value as Skill)}>{SKILLS.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Points" narrow><input type="number" min={0} max={MAX_SKILL} value={points} onInput={(e) => setPoints(e.currentTarget.value)} /></Field>
        {act('skill', 'Set', p !== null && { do: 'skill', who, skill, level: p })}
      </div>
      <div class="row">
        {act('fight', 'Start a street fight', { do: 'fight', who, mobs: false }, false)}
        {act('mobs', 'Start a mob battle', { do: 'fight', who, mobs: true })}
        {act('watch', 'Film them', { do: 'watch', who }, false)}
      </div>
    </Part>
  );
}

const PLACE_LIST = (Object.keys(PLACE_NAMES) as PlaceId[]).sort((a, b) => PLACE_NAMES[a].replace(/^The /, '').localeCompare(PLACE_NAMES[b].replace(/^The /, '')));

function Camera({ state, give }: { state: AdminState; give: Give }) {
  const [place, setPlace] = useState<PlaceId>('square');
  return (
    <Part title="Camera and trouble" note={state.watching ? <>The main camera stays on <b>{state.watching}</b>.</> : 'The cameras choose for themselves.'}>
      <div class="row">
        <Field label="Film a place"><select value={place} onChange={(e) => setPlace(e.currentTarget.value as PlaceId)}>{PLACE_LIST.map((id) => <option key={id} value={id}>{PLACE_NAMES[id]}</option>)}</select></Field>
        <button class="button" onClick={() => give({ do: 'watch', place })}>Film</button>
        <button class="button plain" disabled={!state.watching} onClick={() => give({ do: 'watch' })}>Let go</button>
      </div>
      <p class="label">Somebody, anybody</p>
      <div class="row">
        <button class="button" onClick={() => give({ do: 'fight', who: '', mobs: false })}>Street fight</button>
        <button class="button" onClick={() => give({ do: 'fight', who: '', mobs: true })}>Mob battle</button>
      </div>
      <p class="label">At sea, with a crew of test players. Takes a few minutes.</p>
      <div class="row">
        <button class="button" onClick={() => give({ do: 'sea', foe: 'pirates' })}>Pirates</button>
        <button class="button" onClick={() => give({ do: 'sea', foe: 'kraken' })}>Kraken</button>
      </div>
    </Part>
  );
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);

function World({ state, give }: { state: AdminState; give: Give }) {
  const [season, setSeason] = useState(''), [weather, setWeather] = useState(''), [hour, setHour] = useState('');
  const any = season || weather || hour;
  return (
    <Part title="World" note={state.visiting ? 'You changed the season, weather or hour. A restart undoes that.' : 'The weather changes again by itself after a few minutes.'}>
      <div class="row thirds">
        <Field label="Season"><Picker value={season} onChange={setSeason} options={SEASONS} /></Field>
        <Field label="Weather"><Picker value={weather} onChange={setWeather} options={WEATHER_KINDS} /></Field>
        <Field label="Hour"><select value={hour} onChange={(e) => setHour(e.currentTarget.value)}><option value="">Any</option>{HOURS.map((h) => <option key={h} value={h}>{h}:00</option>)}</select></Field>
      </div>
      <div class="row">
        <button class="button" disabled={!any} onClick={() => give({ do: 'sky', ...(season && { season }), ...(weather && { weather }), ...(hour && { hour: Number(hour) }) })}>Change</button>
        <button class="button plain" disabled={!state.visiting} onClick={() => give({ do: 'sky' })}>Back to normal</button>
      </div>
      <p class="label">Speed of the town</p>
      <div class="row">
        {ADMIN_SPEEDS.map((speed) => <button key={speed} class="choice slim" aria-pressed={state.speed === speed} onClick={() => give({ do: 'speed', speed })}>{speed}×</button>)}
      </div>
      {state.pages !== null && (
        <>
          <p class="label">Stream page: {state.pages === 0 ? 'not open anywhere' : `open ${state.pages === 1 ? 'once' : `${state.pages} times`}`}</p>
          <div class="row"><button class="button" disabled={!state.pages} onClick={() => give({ do: 'reload' })}>Reload it</button></div>
        </>
      )}
    </Part>
  );
}

function History({ state: { log } }: { state: AdminState }) {
  return (
    <Part title="Latest orders" wide>
      {log.length ? <ol class="log">{log.map(({ n, ok, text }) => <li key={n} class={ok ? '' : 'bad'}>{text}</li>)}</ol> : <p class="hint">What came of each button shows up here.</p>}
    </Part>
  );
}

// --- Small parts ------------------------------------------------------------

function Field({ label, narrow, children }: { label: string; narrow?: boolean; children: ComponentChildren }) {
  return <label class={`field ${narrow ? 'narrow' : ''}`}><span>{label}</span>{children}</label>;
}

function Switch({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ComponentChildren }) {
  // It shows what the town says, not what was clicked last.
  return <label class="switch"><input type="checkbox" checked={on} onClick={(e) => { e.preventDefault(); onChange(!on); }} /><span>{children}</span></label>;
}

function CommandSelect({ value, onChange }: { value: CommandName; onChange: (c: CommandName) => void }) {
  return <select value={value} onChange={(e) => onChange(e.currentTarget.value as CommandName)}>{COMMAND_LIST.map((c) => <option key={c} value={c}>!{c}</option>)}</select>;
}

function Picker({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: readonly string[] }) {
  return <select value={value} onChange={(e) => onChange(e.currentTarget.value)}><option value="">Any</option>{options.map((o) => <option key={o} value={o}>{capital(o)}</option>)}</select>;
}
