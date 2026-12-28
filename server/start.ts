import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { channelFrom } from './channel';

/** What `npm start` and "Start the town.cmd" run: asks which chat to read, starts the town, and opens its pages. */
const env = process.env;

if (env.TWITCH_CHANNEL === undefined) {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question('\nWhich Twitch channel should the town listen to?\nType its name, or just press Enter for made-up viewers: ');
  ask.close();
  const channel = channelFrom(answer);
  if (channel) env.TWITCH_CHANNEL = channel;
  else env.CROWD ??= '40';
}

process.on('uncaughtException', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') console.error('\nThe town seems to be running already, in another window. Close that one first.');
  else console.error(error);
  process.exit(1);
});

await import('./main');

const website = env.SITE_URL || `http://localhost:${env.WEBSITE_PORT || 8787}/`;
open(`http://localhost:${env.PORT || 8080}/`);
open(website);
console.log(`
The town is running. Your pages are opening in the browser.
${env.TWITCH_CHANNEL ? `Type !birth in the chat of twitch.tv/${env.TWITCH_CHANNEL}, then enter your Twitch name on the player website.` : 'Pick a name you see in town, and enter it on the player website.'}
Closing this window stops the town, and its characters are not saved yet.
`);

function open(url: string) {
  const [command, ...args] = process.platform === 'win32' ? ['explorer.exe', url] : process.platform === 'darwin' ? ['open', url] : ['xdg-open', url];
  // If it fails, the addresses are on screen anyway.
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
