import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { TownApi } from '../../src/shared';
import { SUPABASE_URL } from '../shared/online';
import { createApp } from './app';
import { playerNamed } from './players';
import { TownLink } from './townLink';

type Env = Record<string, string | undefined>;

/** Serves the player website to this computer. Build the page first, with `npm run build:website`. */
export function startWebsite(town: TownApi, env: Env = process.env): Server {
  const port = Number(env.WEBSITE_PORT) || 8787;
  const siteUrl = `http://localhost:${port}`;
  const channel = env.TWITCH_CHANNEL?.trim();
  const webRoot = fileURLToPath(new URL('../dist/site', import.meta.url));
  if (!existsSync(`${webRoot}/index.html`)) throw new Error('The player website has not been built yet. Run `npm run build:website` first.');
  const app = createApp({
    siteUrl, town, webRoot,
    channelUrl: channel ? `https://www.twitch.tv/${channel}` : null,
    findPlayer: (name) => playerNamed(town, name),
  });
  // A chat name is all it takes to open a character here, so only this computer gets in.
  return createServer(app).listen(port, '127.0.0.1', () => console.log(`Player website, for this computer only: ${siteUrl}/`));
}

/** Connects the town to the online player website. Does nothing without the secret key, which town.env holds. */
export function connectOnline(town: TownApi, env: Env = process.env): TownLink | null {
  const secretKey = env.SUPABASE_SECRET_KEY?.trim();
  const url = env.SUPABASE_URL?.trim() || SUPABASE_URL;
  if (!secretKey || !url) {
    console.log('Online website: not connected, because this computer has no key for it yet.');
    return null;
  }
  const link = new TownLink({ town, url, secretKey, run: `${Date.now()}` });
  link.start();
  return link;
}
