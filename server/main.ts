import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { PretendChat, TwitchChat } from '../src/chat';
import { serveFile } from '../website/server/files';
import { connectOnline, startWebsite } from '../website/server';
import './settings';
import { Town } from './town';

/**
 * The town program. Run it on the streaming computer and point OBS at the address it prints.
 *   TWITCH_CHANNEL  read this channel's chat. Without it, chat is pretend.
 *   CROWD           how many pretend viewers chat (default 0)
 *   PORT            where the stream page is served (default 8080)
 *   SPEED           game seconds per real second, for testing (default 1)
 *   SUPABASE_SECRET_KEY  connects the online player website; see website/README.md. Only used with a real channel.
 * town.env, in the main folder, may hold any of these.
 */
const env = process.env;
const pages = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(`${pages}/index.html`)) {
  console.error('The stream page has not been built yet. Run `npm run build` first.');
  process.exit(1);
}

const channel = env.TWITCH_CHANNEL?.trim();
const chat = channel ? new TwitchChat({ channel }) : new PretendChat({ crowd: Number(env.CROWD) || 0 });
if (chat instanceof TwitchChat) chat.onStatus = (status, detail) => console.log(`Twitch chat #${channel}: ${status}${detail ? ` (${detail})` : ''}`);

const town = new Town(chat, Number(env.SPEED) || 1);
const port = Number(env.PORT) || 8080;

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://town');
  // The page looks for a running town only when asked to.
  if (url.pathname === '/' && !url.searchParams.has('live')) {
    res.writeHead(302, { Location: '/?live' }).end();
    return;
  }
  serveFile(pages, url.pathname, req, res).then(
    (found) => { if (!found) res.writeHead(404).end('Not found'); },
    () => res.destroy(),
  );
});
town.listenOn(server);
town.start();
void chat.start();
// Only this computer can open the stream page and this copy of the player website.
server.listen(port, '127.0.0.1', () => console.log(`Stream page: http://localhost:${port}/`));
startWebsite(town.api);
// Made-up viewers have no Twitch account to sign in with.
if (channel) connectOnline(town.api);
