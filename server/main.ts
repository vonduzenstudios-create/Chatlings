import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { PretendChat, TwitchChat } from '../src/chat';
import { serveFile } from '../website/server/files';
import { connectAdmin, connectOnline, databaseFrom, startWebsite } from '../website/server';
import { TownSaves } from './saves';
import './settings';
import { Town } from './town';

/**
 * The town program. Run it on the streaming computer and point OBS at the address it prints.
 *   TWITCH_CHANNEL  read this channel's chat. Without it, chat is pretend.
 *   CROWD           how many pretend viewers chat (default 0)
 *   PORT            where the stream page is served (default 8080)
 *   SPEED           game seconds per real second, for testing (default 1)
 *   SUPABASE_SECRET_KEY  saves the characters and connects the online player website; see website/README.md. Only used with a real channel.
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

const town = new Town(chat, Number(env.SPEED) || 1, !!channel);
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
// Only this computer can open the stream page and this copy of the player website.
// A second town on this computer stops here, before it can touch the saved characters.
await once(server.listen(port, '127.0.0.1'), 'listening');

// Made-up viewers have no Twitch account to sign in with, and nobody would miss them.
const database = channel ? databaseFrom() : null;
export const saving = database !== null;
const saves = database && new TownSaves({ sim: town.sim, ...database, run: town.run });
// Nobody may be born before the saved characters are back, or their old one would be overwritten.
await saves?.load();

town.listenOn(server);
town.start();
void chat.start();
console.log(`Stream page: http://localhost:${port}/`);
startWebsite(town.api, town.admin);

if (saves) {
  const link = connectOnline(town.api, database, town.run);
  const desk = connectAdmin(town.admin, database, town.run, () => (chat instanceof TwitchChat ? chat.ownerId : null));
  if (chat instanceof TwitchChat) chat.onPageCode = (typed) => link.openPage(typed);
  saves.start(() => {
    console.error('Another computer runs this town now, so this one stops. Its latest changes are not saved.');
    process.exit(1);
  });
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    console.log('Saving everybody...');
    town.stop();
    // A visit that arrives after the last save would tell the database that this town still runs.
    await Promise.race([Promise.all([link.stop(), desk.stop()]), new Promise((done) => setTimeout(done, 2_000))]);
    console.log((await saves.close()) ? 'Everybody is saved.' : 'The database could not be reached. Changes since the last save are lost.');
    process.exit(0);
  };
  // Ctrl+C, a request to stop, and closing the window. Windows allows about ten seconds after that last one.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, close);
} else if (channel) console.log('Nothing is saved and the online website is not connected, because this computer has no key for the database.');
