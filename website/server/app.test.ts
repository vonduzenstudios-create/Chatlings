import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { DemoTown } from '../shared/demoTown';
import { createApp, type AppOptions } from './app';
import { seal } from './cookies';
import { playerNamed } from './players';

const SITE = 'https://town.example';
const SECRET = 'a-secret-that-is-long-enough-for-the-tests';

let server: Server;
afterEach(() => {
  server.closeAllConnections();
  server.close();
});

async function start(options: Partial<AppOptions> = {}) {
  const app = createApp({ siteUrl: SITE, secret: SECRET, town: new DemoTown(), webRoot: null, ...options });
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

  it.each([
    ['a new hairstyle', { part: 'hair', value: 'pigtails' }, 200],
    ['a hairstyle that does not exist', { part: 'hair', value: 'toString' }, 409],
    ['a part that does not exist', { part: 'constructor', value: 'x' }, 400],
    ['a value that is not text', { part: 'hair', value: 3 }, 400],
  ])('answers a wish for %s', async (_, body, status) => {
    const town = new DemoTown();
    const before = town.profileOfUser('demo-jorm')!.appearance;
    const get = await start({ town });
    expect((await get('/api/character/restyle', post(body))).status).toBe(status);
    expect(town.profileOfUser('demo-jorm')!.appearance).toEqual(status === 200 ? { ...before, hair: 'pigtails' } : before);
  });

  it.each([
    ['a pet they have', { pet: 'duck' }, 200, 'duck'],
    ['nobody', { pet: null }, 200, null],
    ['a pet they don’t have', { pet: 'bear' }, 409, 'fox'],
    ['an animal that does not exist', { pet: 'constructor' }, 400, 'fox'],
    ['nothing at all', {}, 400, 'fox'],
  ])('answers a wish for %s to go along', async (_, body, status, follower) => {
    const town = new DemoTown();
    const get = await start({ town });
    expect((await get('/api/character/follow', post(body))).status).toBe(status);
    expect(town.profileOfUser('demo-jorm')!.follower).toBe(follower);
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

describe('opening a character by chat name', () => {
  const byName = () => {
    const town = new DemoTown();
    return { town, findPlayer: (name: string) => playerNamed(town, name) };
  };

  it('signs in whoever has that name', async () => {
    const get = await start(byName());
    expect(await (await get('/api/session')).json()).toMatchObject({ name: null, signIn: { by: 'name' } });
    const reply = await get('/auth/name', post({ name: ' @KIKIplays ' }, ''));
    expect(await reply.json()).toEqual({ ok: true });
    const cookie = cookieFrom(reply, 'session');
    expect(await (await get('/api/character', { headers: { cookie } })).json()).toMatchObject({ name: 'KikiPlays' });
  });

  it('finds nobody for a stranger or a computer-run resident', async () => {
    const options = byName();
    const get = await start(options);
    for (const name of ['Stranger', options.town.profile(0)!.name]) {
      const reply = await get('/auth/name', post({ name }, ''));
      expect(await reply.json()).toEqual({ ok: false });
      expect(cookieFrom(reply, 'session')).toBe('');
    }
  });

  it('refuses another website', async () => {
    const get = await start(byName());
    expect((await get('/auth/name', post({ name: 'Jorm' }, '', 'https://elsewhere.example'))).status).toBe(403);
  });
});
