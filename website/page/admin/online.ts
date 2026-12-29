import { AuthClient } from '@supabase/auth-js';
import type { AdminOrder, AdminState } from '../../../src/shared';
import { SUPABASE_KEY, SUPABASE_URL } from '../../shared/online';
import { whileVisible } from '../whileVisible';
import type { Contact, Desk } from './desk';

type Refusal = 'not-owner' | 'town-closed' | 'too-much';
const SAYS: Record<Refusal, string> = {
  'not-owner': 'Only the owner of the channel can do that.',
  'town-closed': 'The town is not running, so nothing happened.',
  'too-much': 'That was too much at once. Wait a moment.',
};

class SignedOut extends Error {}

/**
 * From any computer. The page and the town only ever meet in the database, which lets nobody in but the owner of the
 * channel, signed in at Twitch: see the migration named admin_page.
 */
export class OnlineDesk implements Desk {
  private auth = new AuthClient({
    url: `${SUPABASE_URL}/auth/v1`, headers: { apikey: SUPABASE_KEY }, storageKey: 'chatlings-admin',
    flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true,
  });
  private tell: (contact: Contact) => void = () => {};

  watch(tell: (contact: Contact) => void) {
    this.tell = tell;
    return whileVisible(1_500, async () => {
      try {
        const answer = await this.call<{ open: boolean; state: AdminState | null } | { refused: Refusal }>('admin_look');
        if ('refused' in answer) return tell({ is: 'not-owner', name: await this.name() });
        // The town looks here every ten seconds, and sends the first news when it has seen that somebody is waiting.
        tell(!answer.open ? { is: 'closed' } : answer.state ? { is: 'live', state: answer.state } : { is: 'waiting' });
      } catch (error) {
        tell({ is: error instanceof SignedOut ? 'signed-out' : 'lost' });
      }
    });
  }

  async order(order: AdminOrder) {
    const answer = await this.call<{ refused?: Refusal }>('admin_order', { wanted: order }).catch(() => {
      throw new Error('That did not get through. Try again.');
    });
    if (answer.refused) throw new Error(SAYS[answer.refused]);
  }

  async signIn() {
    const { error } = await this.auth.signInWithOAuth({ provider: 'twitch', options: { redirectTo: location.origin + location.pathname } });
    if (error) throw error;
  }

  async signOut() {
    await this.auth.signOut({ scope: 'local' });
    this.tell({ is: 'signed-out' });
  }

  private async name(): Promise<string> {
    const about = (await this.auth.getSession()).data.session?.user.user_metadata;
    return String(about?.nickname || about?.name || 'another account');
  }

  private async call<T>(name: string, body: object = {}): Promise<T> {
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
