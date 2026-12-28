/**
 * Sign in with Twitch, using the authorization code flow:
 * https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/
 *
 * The site only needs to know who someone is, so it asks for no permissions,
 * and hands the access token back to Twitch as soon as it has their name.
 */
export interface TwitchUser {
  id: string;
  name: string;
}

export interface TwitchApp {
  clientId: string;
  clientSecret: string;
}

const AUTH = 'https://id.twitch.tv/oauth2';

export function authorizeUrl(app: TwitchApp, redirectUri: string, state: string): string {
  const query = new URLSearchParams({
    client_id: app.clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: '',
    state,
  });
  return `${AUTH}/authorize?${query}`;
}

export async function signIn(
  app: TwitchApp,
  redirectUri: string,
  code: string,
  request: typeof fetch = fetch,
): Promise<TwitchUser> {
  const timeout = () => AbortSignal.timeout(10_000);
  const tokenResponse = await request(`${AUTH}/token`, {
    method: 'POST',
    signal: timeout(),
    body: new URLSearchParams({
      client_id: app.clientId,
      client_secret: app.clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    }),
  });
  if (!tokenResponse.ok) throw new Error(`Twitch refused the sign-in code (${tokenResponse.status})`);
  const { access_token: token } = (await tokenResponse.json()) as { access_token: string };

  const userResponse = await request('https://api.twitch.tv/helix/users', {
    signal: timeout(),
    headers: { Authorization: `Bearer ${token}`, 'Client-Id': app.clientId },
  });
  if (!userResponse.ok) throw new Error(`Twitch did not say who signed in (${userResponse.status})`);
  const { data } = (await userResponse.json()) as { data: { id: string; login: string; display_name: string }[] };
  const user = data[0];
  if (!user) throw new Error('Twitch returned no user for the sign-in');

  // Best effort: an unused token expires by itself within hours.
  request(`${AUTH}/revoke`, {
    method: 'POST',
    signal: timeout(),
    body: new URLSearchParams({ client_id: app.clientId, token }),
  }).catch(() => {});

  return { id: user.id, name: user.display_name || user.login };
}
