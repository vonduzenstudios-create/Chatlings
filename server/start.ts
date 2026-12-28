import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { channelFrom } from './channel';
import './settings';

/** What `npm start` and "Start the town.cmd" run: asks which chat to read, starts the town, and says where its pages are. */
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

const { saving } = await import('./main');

// A town with a real channel is shown by OBS. Every restart would only add more browser tabs, each drawing the whole town.
if (!env.TWITCH_CHANNEL) {
  open(`http://localhost:${env.PORT || 8080}/`);
  open(`http://localhost:${env.WEBSITE_PORT || 8787}/`);
}
console.log(`
The town is running. ${env.TWITCH_CHANNEL ? 'To see it here, hold Ctrl and click an address in this window.' : 'Its pages are opening in the browser.'}
${env.TWITCH_CHANNEL ? `Type !birth in the chat of twitch.tv/${env.TWITCH_CHANNEL}, then enter your Twitch name on the player website.` : 'Pick a name you see in town, and enter it on the player website.'}
Closing this window stops the town. ${saving ? 'Its characters are saved, and come back when you start it again.' : 'Its characters are not saved.'}
`);

function open(url: string) {
  const [command, ...args] = process.platform === 'win32' ? ['explorer.exe', url] : process.platform === 'darwin' ? ['open', url] : ['xdg-open', url];
  // If it fails, the addresses are on screen anyway.
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
