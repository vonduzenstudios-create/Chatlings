import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { TownApi } from '../../src/shared';
import { SUPABASE_URL } from '../shared/online';
import { AdminLink } from './adminLink';
import { createApp, type AdminDesk } from './app';
import { playerNamed } from './players';
import { TownLink } from './townLink';

type Env = Record<string, string | undefined>;

/** Serves the player website to this computer. Build the page first, with `npm run build:website`. */
export function startWebsite(town: TownApi, admin: AdminDesk, env: Env = process.env): Server {
  const port = Number(env.WEBSITE_PORT) || 8787;
  const siteUrl = `http://localhost:${port}`;
  const channel = env.TWITCH_CHANNEL?.trim();
  const webRoot = fileURLToPath(new URL('../dist/site', import.meta.url));
  if (!existsSync(`${webRoot}/index.html`)) throw new Error('The player website has not been built yet. Run `npm run build:website` first.');
  const app = createApp({
    siteUrl, town, webRoot, admin,
    channelUrl: channel ? `https://www.twitch.tv/${channel}` : null,
    findPlayer: (name) => playerNamed(town, name),
  });
  // A chat name is all it takes to open a character here, so only this computer gets in.
  return createServer(app).listen(port, '127.0.0.1', () => {
    console.log(`Player website, for this computer only: ${siteUrl}/`);
    console.log(`Admin page, for this computer only: ${siteUrl}/admin.html`);
  });
}

/** Where the database is, and the secret key to it, which town.env holds. Null on a computer without the key. */
export function databaseFrom(env: Env = process.env): { url: string; secretKey: string } | null {
  const secretKey = env.SUPABASE_SECRET_KEY?.trim();
  const url = env.SUPABASE_URL?.trim() || SUPABASE_URL;
  return secretKey && url ? { url, secretKey } : null;
}

/** Connects the town to the online player website. */
export function connectOnline(town: TownApi, database: { url: string; secretKey: string }, run: string): TownLink {
  const link = new TownLink({ town, ...database, run });
  link.start();
  return link;
}

/** Connects the town to the online admin page. `owner` is the Twitch id of the only person who may use it, once that is known. */
export function connectAdmin(admin: AdminDesk, database: { url: string; secretKey: string }, run: string, owner: () => string | null): AdminLink {
  const link = new AdminLink({ admin, ...database, run, owner });
  link.start();
  return link;
}
