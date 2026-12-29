import { AuthClient } from '@supabase/auth-js';
import { isToolMetal, GOODS, ITEMS, LANDS, MATERIALS, MOBS, SLOTS, TOOL_KINDS, type Appearance, type ItemId, type Slot } from '../../../src/shared';
import { withFeatures } from '../../../src/models/people/looks';
import type { CharacterView, ChangeReply, Session } from '../../shared/api';
import { SUPABASE_KEY, SUPABASE_URL, TWITCH_CHANNEL } from '../../shared/online';
import type { Backend, Watcher } from './backend';

const LOOK_EVERY = 5000;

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

/** The public site: signs in with Twitch through Supabase, and reads the characters that the town leaves there. */
export class OnlineBackend implements Backend {
  private auth = new AuthClient({
    url: `${SUPABASE_URL}/auth/v1`,
    headers: { apikey: SUPABASE_KEY },
    storageKey: 'chatlings',
    flowType: 'pkce',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  });
  private last: { hash: string; view: CharacterView | null } | null = null;
  /** Counts changes, to ignore answers that were on their way before one. */
  private changes = 0;

  async session(): Promise<Session> {
    const { data, error } = await this.auth.getSession();
    if (error) throw error;
    const about = data.session?.user.user_metadata;
    // Only for greeting them. Which character is theirs is decided by the database.
    const name = about ? String(about.nickname || about.name || 'you') : null;
    return { name, signIn: { by: 'twitch' }, channelUrl: `https://www.twitch.tv/${TWITCH_CHANNEL}` };
  }

  async signIn(): Promise<void> {
    const { error } = await this.auth.signInWithOAuth({
      provider: 'twitch',
      options: { redirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
  }

  async signInAsDemo(): Promise<void> {}

  async signInByName(): Promise<boolean> {
    return false;
  }

  async signOut(): Promise<void> {
    this.last = null;
    await this.auth.signOut({ scope: 'local' });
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
    const character = this.read(answer);
    return character ? { ok: true, character } : { ok: false, reason: 'no-such-character' };
  }

  watch({ onCharacter, onContact, onSignedOut }: Watcher): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const look = async () => {
      clearTimeout(timer);
      try {
        const { changes } = this;
        const answer = await this.call<Answer>('my_character', { known: this.last?.hash ?? null });
        if (stopped) return;
        onContact(answer.open ? 'live' : 'closed');
        if (changes === this.changes) onCharacter(this.read(answer));
      } catch (error) {
        if (stopped) return;
        if (error instanceof SignedOut) return onSignedOut();
        onContact('lost');
      }
      // A page nobody is looking at stays quiet, and catches up when they come back.
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(look, LOOK_EVERY);
    };
    const wake = () => void (document.hidden ? clearTimeout(timer) : look());
    document.addEventListener('visibilitychange', wake);
    void look();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }

  private read({ hash, view, seconds, open }: Answer): CharacterView | null {
    if (view !== undefined) this.last = { hash, view: view && known(view) };
    const now = this.last?.view;
    return now ? later(now, seconds, open) : null;
  }

  private async call<T>(name: string, body: object): Promise<T> {
    const { data, error } = await this.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new SignedOut();
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 401) throw new SignedOut();
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response.json();
  }
}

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
