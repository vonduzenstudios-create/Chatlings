import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_PLAYERS, DemoTown } from '../shared/demoTown';
import { createApp, type AppOptions } from './app';
import { seal } from './cookies';

const SITE = 'https://town.example';
const SECRET = 'a-secret-that-is-long-enough-for-the-tests';
const config = { port: 0, siteUrl: SITE, sessionSecret: SECRET, twitch: { clientId: 'app', clientSecret: 'hush' }, channelUrl: null };

let server: Server;
afterEach(() => {
  server.closeAllConnections();
  server.close();
});

async function start(options: Partial<AppOptions> = {}) {
  const app = createApp({ config, town: new DemoTown(), webRoot: null, ...options });
  server = createServer(app);
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return (path: string, init: RequestInit = {}) => fetch(base + path, { redirect: 'manual', ...init });
}

const signedInAs = (id: string, expiresAt = Date.now() + 60_000) => `session=${seal(SECRET, 'session', { id, name: 'Jorm' }, expiresAt)}`;
const post = (body: unknown, cookie = signedInAs('demo-jorm'), origin = SITE): RequestInit => ({
  method: 'POST', headers: { cookie, origin }, body: JSON.stringify(body),
});
const cookieFrom = (response: Response, name: string) =>
  response.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(';')[0] ?? '';

describe('who can see and change a character', () => {
  it('shows a player their own character', async () => {
    const get = await start();
    const response = await get('/api/character', { headers: { cookie: signedInAs('demo-jorm') } });
    expect(await response.json()).toMatchObject({ name: 'Jorm', camera: expect.toSatisfy((c) => c === 'alt' || c === null) });
  });

  it('answers null for someone who has not been born', async () => {
    const get = await start();
    const response = await get('/api/character', { headers: { cookie: signedInAs('stranger') } });
    expect(await response.json()).toBeNull();
  });

  it.each([
    ['no cookie', ''],
    ['an expired cookie', signedInAs('demo-jorm', Date.now() - 1)],
    ['a cookie signed with another secret', `session=${seal('x'.repeat(40), 'session', { id: 'demo-jorm' }, Date.now() + 60_000)}`],
    ['a sign-in cookie used as a session', `session=${seal(SECRET, 'signin', { id: 'demo-jorm' }, Date.now() + 60_000)}`],
    ['nonsense', 'session=abc.def'],
  ])('refuses %s', async (_, cookie) => {
    const get = await start();
    expect((await get('/api/character', { headers: { cookie } })).status).toBe(401);
  });

  it('puts on an owned item in the town itself', async () => {
    const town = new DemoTown();
    const get = await start({ town });
    const response = await get('/api/character/equip', post({ slot: 'hat', item: 'top-hat' }));
    expect(await response.json()).toMatchObject({ ok: true, character: { gear: { hat: 'top-hat' } } });
    expect(town.profileOfUser('demo-jorm')?.gear.hat).toBe('top-hat');
  });

  it.each([
    ['an item they never found', { slot: 'hat', item: 'party-hat' }, 409],
    ['a hat as a top', { slot: 'top', item: 'top-hat' }, 409],
    ['an item that does not exist', { slot: 'hat', item: 'toString' }, 400],
    ['a slot that does not exist', { slot: 'tail', item: null }, 400],
    ['a missing item', { slot: 'hat' }, 400],
  ])('refuses %s', async (_, body, status) => {
    const town = new DemoTown();
    const get = await start({ town });
    expect((await get('/api/character/equip', post(body))).status).toBe(status);
    expect(town.profileOfUser('demo-jorm')?.gear).toMatchObject({ hat: 'rain-hat', top: null });
  });

  it('refuses changes sent from another website', async () => {
    const get = await start();
    const response = await get('/api/character/equip', post({ slot: 'hat', item: null }, undefined, 'https://elsewhere.example'));
    expect(response.status).toBe(403);
  });

  it('sends the character again when something changes', async () => {
    const town = new DemoTown();
    const get = await start({ town });
    const response = await get('/api/character/live', { headers: { cookie: signedInAs('demo-jorm') } });
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    expect((await reader.read()).value).toContain('"hat":"rain-hat"');
    town.equip(town.profileOfUser('demo-jorm')!.id, 'hat', null);
    expect((await reader.read()).value).toContain('"hat":null');
    await reader.cancel();
  });
});

describe('signing in with Twitch', () => {
  const twitch = () =>
    vi.fn<typeof fetch>(async (url) => {
      const { pathname } = new URL(String(url));
      if (pathname.endsWith('/token')) return Response.json({ access_token: 'token-1' });
      if (pathname.endsWith('/users')) return Response.json({ data: [{ id: 'demo-jorm', login: 'jorm', display_name: 'Jorm' }] });
      return new Response();
    });

  it('goes to Twitch and comes back signed in', async () => {
    const request = twitch();
    const get = await start({ fetch: request });
    const away = await get('/auth/twitch');
    const target = new URL(away.headers.get('location')!);
    expect(target.origin + target.pathname).toBe('https://id.twitch.tv/oauth2/authorize');
    expect(target.searchParams.get('redirect_uri')).toBe(`${SITE}/auth/callback`);

    const state = target.searchParams.get('state')!;
    const back = await get(`/auth/callback?code=abc&state=${state}`, { headers: { cookie: cookieFrom(away, 'signin') } });
    expect(back.headers.get('location')).toBe('/');
    const session = back.headers.getSetCookie().find((c) => c.startsWith('session='))!;
    expect(session).toMatch(/HttpOnly; SameSite=Lax; .*Secure/);

    const cookie = cookieFrom(back, 'session');
    expect(await (await get('/api/session', { headers: { cookie } })).json()).toMatchObject({ name: 'Jorm', demoPlayers: null });
    expect(await (await get('/api/character', { headers: { cookie } })).json()).toMatchObject({ name: 'Jorm' });
    // The access token is handed back once it has done its job.
    expect(String(request.mock.lastCall![0])).toContain('/revoke');
  });

  it('refuses a sign-in this browser did not start', async () => {
    const request = twitch();
    const get = await start({ fetch: request });
    const back = await get('/auth/callback?code=abc&state=guess');
    expect(back.headers.get('location')).toBe('/?signin=failed');
    expect(cookieFrom(back, 'session')).toBe('');
    expect(request).not.toHaveBeenCalled();
  });

  it('never offers pretend players on the real site', async () => {
    const get = await start();
    expect((await get('/auth/demo', post({ userId: 'demo-jorm' }))).status).toBe(404);
    server.close();
    const demo = await start({ demoPlayers: DEMO_PLAYERS });
    expect((await demo('/auth/demo', post({ userId: 'demo-jorm' }))).status).toBe(200);
  });
});
