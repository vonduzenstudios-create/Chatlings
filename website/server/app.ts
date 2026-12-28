import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ITEMS, SLOTS, type ItemId, type Slot, type TownApi } from '../../src/shared';
import { dress, viewOf, type DemoPlayer, type Session, type SignIn } from '../shared/api';
import type { Config } from './config';
import { readCookies, seal, setCookie, unseal } from './cookies';
import { serveFile } from './files';
import { authorizeUrl, signIn, type TwitchUser } from './twitch';

const SESSION_DAYS = 30;
const DAY = 24 * 60 * 60;
const LIVE_INTERVAL = 2000;
const HEARTBEAT = 25_000;
const MAX_BODY = 4096;

export interface AppOptions {
  config: Config;
  town: TownApi;
  /** The built page. Null while Vite serves it in development. */
  webRoot: string | null;
  /** Lets anyone sign in as one of these pretend players. Only for trying the site out. */
  demoPlayers?: DemoPlayer[];
  /** Lets anyone sign in as whoever they name. Only for a site that nobody else can open. */
  findPlayer?: (name: string) => TwitchUser | null;
  fetch?: typeof fetch;
}

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

class HttpError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

export function createApp({ config, town, webRoot, demoPlayers, findPlayer, fetch: request = fetch }: AppOptions): Handler {
  const secure = config.siteUrl.startsWith('https://');
  const siteOrigin = new URL(config.siteUrl).origin;
  const signInWay: SignIn = findPlayer ? { by: 'name' } : demoPlayers ? { by: 'demo', players: demoPlayers } : { by: 'twitch' };
  const redirectUri = `${config.siteUrl}/auth/callback`;

  function currentUser(req: IncomingMessage): TwitchUser | null {
    const token = readCookies(req.headers.cookie).get('session');
    return unseal(config.sessionSecret, 'session', token, Date.now()) as TwitchUser | null;
  }

  function requireUser(req: IncomingMessage): TwitchUser {
    const user = currentUser(req);
    if (!user) throw new HttpError(401, 'signed-out');
    return user;
  }

  /** Stops other websites from acting for a signed-in player. */
  function requireSameSite(req: IncomingMessage): void {
    if (req.headers.origin !== siteOrigin) throw new HttpError(403, 'wrong-origin');
  }

  function sessionCookie(user: TwitchUser): string {
    const value = seal(config.sessionSecret, 'session', user, Date.now() + SESSION_DAYS * DAY * 1000);
    return setCookie('session', value, SESSION_DAYS * DAY, secure);
  }

  function live(res: ServerResponse, user: TwitchUser): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    let sentAt = 0;
    let last: string | undefined;
    const send = () => {
      const json = JSON.stringify(viewOf(town, user.id));
      if (json !== last) res.write(`data: ${json}\n\n`);
      // Someone who is not born yet has no news, and a silent connection gets closed on the way.
      else if (Date.now() - sentAt > HEARTBEAT) res.write(': still here\n\n');
      else return;
      last = json;
      sentAt = Date.now();
    };
    send();
    const timer = setInterval(send, LIVE_INTERVAL);
    res.on('close', () => clearInterval(timer));
  }

  async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', config.siteUrl);
    switch (`${req.method} ${url.pathname}`) {
      case 'GET /api/session': {
        const user = currentUser(req);
        const session: Session = {
          name: user?.name ?? null,
          signIn: signInWay,
          channelUrl: config.channelUrl,
        };
        return json(res, 200, session);
      }

      case 'GET /api/character':
        return json(res, 200, viewOf(town, requireUser(req).id));

      case 'GET /api/character/live':
        return live(res, requireUser(req));

      case 'POST /api/character/equip': {
        requireSameSite(req);
        const user = requireUser(req);
        const { slot, item } = await readJson(req);
        if (!isSlot(slot) || !(item === null || isItem(item))) throw new HttpError(400, 'bad-request');
        const result = dress(town, user.id, slot, item);
        return json(res, result.ok ? 200 : 409, result);
      }

      case 'GET /auth/twitch': {
        if (!config.twitch) throw new HttpError(404, 'not-found');
        const state = randomBytes(24).toString('base64url');
        const cookie = setCookie('signin', seal(config.sessionSecret, 'signin', state, Date.now() + 600_000), 600, secure);
        return redirect(res, authorizeUrl(config.twitch, redirectUri, state), [cookie]);
      }

      case 'GET /auth/callback': {
        if (!config.twitch) throw new HttpError(404, 'not-found');
        const expected = unseal(config.sessionSecret, 'signin', readCookies(req.headers.cookie).get('signin'), Date.now());
        const clear = setCookie('signin', '', 0, secure);
        const code = url.searchParams.get('code');
        if (!code || !expected || url.searchParams.get('state') !== expected) {
          const declined = url.searchParams.get('error') === 'access_denied';
          return redirect(res, declined ? '/' : '/?signin=failed', [clear]);
        }
        try {
          const user = await signIn(config.twitch, redirectUri, code, request);
          return redirect(res, '/', [clear, sessionCookie(user)]);
        } catch (error) {
          console.error('Sign-in failed:', error);
          return redirect(res, '/?signin=failed', [clear]);
        }
      }

      case 'POST /auth/demo': {
        if (!demoPlayers) throw new HttpError(404, 'not-found');
        requireSameSite(req);
        const { userId } = await readJson(req);
        const player = demoPlayers.find((p) => p.userId === userId);
        if (!player) throw new HttpError(400, 'bad-request');
        res.setHeader('Set-Cookie', sessionCookie({ id: player.userId, name: player.name }));
        return json(res, 200, { ok: true });
      }

      case 'POST /auth/name': {
        if (!findPlayer) throw new HttpError(404, 'not-found');
        requireSameSite(req);
        const { name } = await readJson(req);
        if (typeof name !== 'string') throw new HttpError(400, 'bad-request');
        const player = findPlayer(name);
        if (!player) return json(res, 200, { ok: false });
        res.setHeader('Set-Cookie', sessionCookie(player));
        return json(res, 200, { ok: true });
      }

      case 'POST /auth/signout':
        requireSameSite(req);
        res.setHeader('Set-Cookie', setCookie('session', '', 0, secure));
        return json(res, 200, { ok: true });
    }

    const isPage = req.method === 'GET' || req.method === 'HEAD';
    const isApi = url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/');
    if (webRoot && isPage && !isApi && (await serveFile(webRoot, url.pathname, req, res))) return;
    throw new HttpError(404, 'not-found');
  }

  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    try {
      await route(req, res);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) console.error(`${req.method} ${req.url?.split('?')[0]} failed:`, error);
      if (res.headersSent) return void res.end();
      json(res, status, { ok: false, reason: error instanceof HttpError ? error.message : 'server-error' });
    }
  };
}

const isSlot = (value: unknown): value is Slot => SLOTS.includes(value as Slot);
const isItem = (value: unknown): value is ItemId => typeof value === 'string' && Object.hasOwn(ITEMS, value);

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function redirect(res: ServerResponse, to: string, cookies: string[]): void {
  res.writeHead(302, { Location: to, 'Set-Cookie': cookies, 'Cache-Control': 'no-store' });
  res.end();
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let text = '';
  for await (const chunk of req.setEncoding('utf8')) {
    text += chunk;
    if (text.length > MAX_BODY) throw new HttpError(413, 'too-large');
  }
  try {
    const value: unknown = JSON.parse(text);
    if (value && typeof value === 'object') return value as Record<string, unknown>;
  } catch {
    // Falls through to the error below.
  }
  throw new HttpError(400, 'bad-request');
}
