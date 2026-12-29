import { isToolMetal, GOODS, ITEMS, LANDS, MATERIALS, MOBS, SLOTS, TOOL_KINDS, type Appearance, type ItemId, type Slot } from '../../../src/shared';
import { withFeatures } from '../../../src/models/people/looks';
import type { CharacterView, ChangeReply, Session } from '../../shared/api';
import { SUPABASE_KEY, SUPABASE_URL, TWITCH_CHANNEL } from '../../shared/online';
import type { Backend, CodeAsker, Watcher } from './backend';

const LOOK_EVERY = 5000;
/** Somebody who just typed their code is waiting for this. */
const ASK_EVERY = 2000;

/** What the database answers. `view` is missing when it is still the one with the hash we sent. */
interface Answer {
  hash: string;
  view?: CharacterView | null;
  /** How long ago the town sent it. */
  seconds: number;
  /** Whether the town is running. */
  open: boolean;
}

type Refusal = { refused: Extract<ChangeReply, { ok: false }>['reason'] };

class SignedOut extends Error {}

/** What this browser keeps: the secret key of the page that opens its player's own character. */
interface Mine {
  key: string;
  name: string;
}
/** A page whose code nobody has typed yet, and whose character it is for. */
interface Asked extends Mine {
  code: string;
}

/** The last character that came, to work out what it is like now. */
interface Seen {
  hash: string;
  view: CharacterView | null;
}

/**
 * The public site. It reads the characters that the town leaves in Supabase. Anybody can look at them; players show
 * that one is theirs by typing a code from this page in chat. The database decides who may change what.
 */
export class OnlineBackend implements Backend {
  private mine: { last?: Seen } = {};
  /** Counts changes, to ignore answers that were on their way before one. */
  private changes = 0;

  async session(): Promise<Session> {
    return { name: kept.mine.get()?.name ?? null, signIn: { by: 'code' }, channelUrl: `https://www.twitch.tv/${TWITCH_CHANNEL}` };
  }

  hasCode(name: string): boolean {
    return kept.asked.get()?.name === name;
  }

  askCode(name: string, { onCode, onOpened }: CodeAsker): () => void {
    let code: string | null = null;
    const stop = whileVisible(ASK_EVERY, async (stopped) => {
      try {
        // Another tab may have asked for a newer code meanwhile.
        let asked = kept.asked.get();
        if (asked?.name !== name) asked = null;
        const now = asked && (await this.call<{ open: boolean; waiting?: true; name?: string }>('my_page', {}, asked.key));
        if (stopped()) return;
        if (asked && now?.name) {
          kept.mine.set({ key: asked.key, name: now.name });
          kept.asked.set(null);
          this.mine = {};
          stop();
          return onOpened();
        }
        if (!asked || !now?.waiting) {
          const fresh = await this.call<{ key: string; code: string } | { refused: 'too-many' | 'no-such-character' }>('ask_page', { who: name }, kept.asked.get()?.key);
          if (stopped()) return;
          if ('refused' in fresh) return onCode((code = null), fresh.refused);
          asked = { ...fresh, name };
          kept.asked.set(asked);
        }
        code = asked.code;
        onCode(code, now && !now.open ? 'closed' : 'waiting');
      } catch {
        if (!stopped()) onCode(code, 'lost');
      }
    });
    return stop;
  }

  async signInAsDemo(): Promise<void> {}

  async signInByName(): Promise<boolean> {
    return false;
  }

  async signOut(everywhere = false): Promise<void> {
    const left = this.call('leave_page', { everywhere });
    // On this page alone, forgetting the key is enough.
    await (everywhere ? left : left.catch(() => {}));
    this.forget();
  }

  private forget(): void {
    this.mine = {};
    kept.mine.set(null);
  }

  async equip(slot: Slot, item: ItemId | null): Promise<ChangeReply> {
    return this.change('wear', { wanted_slot: slot, wanted_item: item });
  }

  async restyle(part: keyof Appearance, value: string): Promise<ChangeReply> {
    return this.change('restyle', { wanted_part: part, wanted_value: value });
  }

  private async change(name: string, body: object): Promise<ChangeReply> {
    this.changes++;
    const answer = await this.call<Answer | Refusal>(name, body);
    if ('refused' in answer) return { ok: false, reason: answer.refused };
    this.changes++;
    const character = read(this.mine, answer);
    return character ? { ok: true, character } : { ok: false, reason: 'no-such-character' };
  }

  watch({ onCharacter, onPrivate, onContact, onSignedOut }: Watcher, name?: string): () => void {
    const seen = name === undefined ? this.mine : {};
    const stop = whileVisible(LOOK_EVERY, async (stopped) => {
      try {
        const { changes } = this;
        const known = seen.last?.hash ?? null;
        const answer =
          name === undefined
            ? await this.call<Answer>('my_character', { known })
            : await this.call<Answer | { refused: 'no-such-character' | 'private' }>('look_up', { who: name, known });
        if (stopped()) return;
        if ('refused' in answer) {
          onContact('live');
          return answer.refused === 'private' ? onPrivate() : onCharacter(null);
        }
        onContact(answer.open ? 'live' : 'closed');
        if (changes === this.changes) onCharacter(read(seen, answer));
      } catch (error) {
        if (stopped()) return;
        if (!(error instanceof SignedOut)) return onContact('lost');
        stop();
        this.forget();
        onSignedOut();
      }
    });
    return stop;
  }

  private async call<T>(name: string, body: object, key = kept.mine.get()?.key): Promise<T> {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(key && { 'x-page-key': key }) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 401) throw new SignedOut();
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    // Nothing comes back from leaving.
    return response.status === 204 ? (undefined as T) : response.json();
  }
}

function read(seen: { last?: Seen }, { hash, view, seconds, open }: Answer): CharacterView | null {
  if (view !== undefined) seen.last = { hash, view: view && known(view) };
  const now = seen.last?.view;
  return now ? later(now, seconds, open) : null;
}

/** Does something now and then again and again. A page nobody is looking at stays quiet, and catches up when they come back. */
function whileVisible(every: number, look: (stopped: () => boolean) => Promise<void>): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let busy = false;
  const again = async () => {
    clearTimeout(timer);
    if (busy) return;
    busy = true;
    await look(() => stopped);
    busy = false;
    if (!stopped && !document.hidden) timer = setTimeout(again, every);
  };
  const wake = () => void (document.hidden ? clearTimeout(timer) : again());
  document.addEventListener('visibilitychange', wake);
  // Not before the caller has the function that stops it.
  timer = setTimeout(again);
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', wake);
  };
}

/** Something the browser keeps between visits, or only until the page closes when it isn't allowed to. */
function keeper<T>(place: string) {
  let text: string | null = null;
  return {
    get(): T | null {
      try {
        text = localStorage.getItem(place);
      } catch {}
      return text === null ? null : (JSON.parse(text) as T);
    },
    set(value: T | null): void {
      text = value && JSON.stringify(value);
      try {
        if (text === null) localStorage.removeItem(place);
        else localStorage.setItem(place, text);
      } catch {}
    },
  };
}

const kept = { mine: keeper<Mine>('chatlings-mine'), asked: keeper<Asked>('chatlings-asked') };

/**
 * Makes up for a town that runs another version of the game: leaves out items and materials this page doesn't know,
 * and fills in a body, a face, an empty bank and no medals for a town that doesn't send them.
 */
function known(view: CharacterView): CharacterView {
  const isKnown = (id: ItemId | null) => id !== null && Object.hasOwn(ITEMS, id);
  const gear = { ...view.gear };
  for (const slot of SLOTS) if (!isKnown(gear[slot])) gear[slot] = null;
  return {
    ...view, gear,
    appearance: { ...withFeatures(view.appearance), ...view.appearance },
    banked: view.banked ?? 0,
    medals: view.medals ?? { gold: 0, silver: 0, bronze: 0 },
    materials: Object.fromEntries(Object.entries(view.materials ?? {}).filter(([id]) => Object.hasOwn(MATERIALS, id))),
    pack: view.pack && Object.hasOwn(GOODS, view.pack.goods) && Object.hasOwn(LANDS, view.pack.to) ? view.pack : null,
    tools: Object.fromEntries(Object.entries(view.tools ?? {}).filter(([kind, t]) => TOOL_KINDS.some((k) => k === kind) && isToolMetal(t?.metal))),
    makers: view.makers ?? {},
    fed: view.fed ?? null,
    mobs: (view.mobs ?? []).filter((m) => Object.hasOwn(MOBS, m.kind)),
    owned: view.owned.filter(isKnown),
  };
}

/** The same character some seconds after the town described them. In a closed town nobody grows older. */
export function later(view: CharacterView, seconds: number, open: boolean): CharacterView {
  const lived = open ? seconds : 0;
  const { fed } = view;
  return {
    ...view,
    age: view.age + lived,
    sleepsIn: view.sleepsIn === null ? null : Math.max(0, view.sleepsIn - lived),
    fed: fed && fed.left > lived ? { ...fed, left: fed.left - lived } : null,
    diary: view.diary.map((d) => ({ ...d, ago: d.ago + seconds })),
  };
}
