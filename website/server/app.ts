import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { LOOKS } from '../../src/models/people/looks';
import { ITEMS, SLOTS, type AdminState, type Appearance, type ItemId, type Slot, type TownApi } from '../../src/shared';
import { dress, restyle, viewOf, type DemoPlayer, type Session } from '../shared/api';
import { readCookies, seal, setCookie, unseal } from './cookies';
import { serveFile } from './files';

const SESSION_DAYS = 30;
const DAY = 24 * 60 * 60;
const LIVE_INTERVAL = 2000;
const HEARTBEAT = 25_000;
const MAX_BODY = 4096;

/** Someone signed in: their id in chat, and the name to greet them with. */
export interface Player {
  id: string;
  name: string;
}

export interface AdminDesk {
  state(): AdminState;
  order(wanted: unknown): void;
}

export interface AppOptions {
  siteUrl: string;
  /** The channel's address on Twitch, once there is one. */
  channelUrl?: string | null;
  town: TownApi;
  /** The built page. Null while Vite serves it in development. */
  webRoot: string | null;
  /** Anyone may sign in as one of these pretend players, or as whoever `findPlayer` knows by name. */
  demoPlayers?: DemoPlayer[];
  findPlayer?: (name: string) => Player | null;
  /** What the admin page works. Only for a site that nobody but the owner of the town can reach. */
  admin?: AdminDesk;
  /** Signs the sign-in cookies. A new one signs everyone out. */
  secret?: string;
}

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

class HttpError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

/**
 * The player website for the computer that runs the town. There is no real sign-in, so nobody else may reach it.
 * Players use the online site, which goes through the database: see townLink.ts.
 */
export function createApp(options: AppOptions): Handler {
  const { siteUrl, channelUrl = null, town, webRoot, demoPlayers, findPlayer, admin, secret = randomBytes(32).toString('hex') } = options;
  const siteOrigin = new URL(siteUrl).origin;

  function currentUser(req: IncomingMessage): Player | null {
    const token = readCookies(req.headers.cookie).get('session');
    return unseal(secret, 'session', token, Date.now()) as Player | null;
  }

  function requireUser(req: IncomingMessage): Player {
    const user = currentUser(req);
    if (!user) throw new HttpError(401, 'signed-out');
    return user;
  }

  /** Stops other websites from acting for a signed-in player. */
  function requireSameSite(req: IncomingMessage): void {
    if (req.headers.origin !== siteOrigin) throw new HttpError(403, 'wrong-origin');
  }

  /** Stops a website that has its own address point to this computer, which would make it look like the same site. */
  function requireThisSite(req: IncomingMessage): void {
    if (req.headers.host !== new URL(siteUrl).host) throw new HttpError(403, 'wrong-host');
  }

  function sessionCookie(user: Player): string {
    const value = seal(secret, 'session', user, Date.now() + SESSION_DAYS * DAY * 1000);
    return setCookie('session', value, SESSION_DAYS * DAY);
  }

  function live(res: ServerResponse, user: Player): void {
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
    const url = new URL(req.url ?? '/', siteUrl);
    switch (`${req.method} ${url.pathname}`) {
      case 'GET /api/session': {
        const user = currentUser(req);
        const session: Session = {
          name: user?.name ?? null,
          signIn: demoPlayers ? { by: 'demo', players: demoPlayers } : { by: 'name' },
          channelUrl,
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

      case 'POST /api/character/restyle': {
        requireSameSite(req);
        const user = requireUser(req);
        const { part, value } = await readJson(req);
        if (!isLookPart(part) || typeof value !== 'string') throw new HttpError(400, 'bad-request');
        const result = restyle(town, user.id, part, value);
        return json(res, result.ok ? 200 : 409, result);
      }

      case 'GET /api/admin':
        if (!admin) throw new HttpError(404, 'not-found');
        requireThisSite(req);
        return json(res, 200, admin.state());

      case 'POST /api/admin': {
        if (!admin) throw new HttpError(404, 'not-found');
        requireThisSite(req);
        requireSameSite(req);
        admin.order(await readJson(req));
        return json(res, 200, admin.state());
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
        res.setHeader('Set-Cookie', setCookie('session', '', 0));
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
const isLookPart = (value: unknown): value is keyof Appearance => typeof value === 'string' && Object.hasOwn(LOOKS, value);
const isItem = (value: unknown): value is ItemId => typeof value === 'string' && Object.hasOwn(ITEMS, value);

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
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
