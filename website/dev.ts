/** Runs the website on this computer, with a small town and pretend players in place of Twitch. */
import { createServer as createHttpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app';
import { DEMO_PLAYERS, DemoTown } from './shared/demoTown';

const port = Number(process.env.WEBSITE_PORT ?? 5174);
const town = new DemoTown();
setInterval(() => town.tick(1), 1000);

const app = createApp({
  config: {
    local: true,
    port,
    siteUrl: `http://localhost:${port}`,
    sessionSecret: 'only-for-pretend-players-on-this-computer',
    twitch: null,
    channelUrl: null,
  },
  town,
  webRoot: null,
  demoPlayers: DEMO_PLAYERS,
});

const http = createHttpServer();
const vite = await createViteServer({
  configFile: fileURLToPath(new URL('./vite.config.ts', import.meta.url)),
  server: { middlewareMode: true, hmr: { server: http } },
});
http.on('request', (req, res) => {
  if (/^\/(api|auth)\//.test(req.url ?? '')) void app(req, res);
  else vite.middlewares(req, res);
});
// Only this computer can reach it: anyone who can open it may sign in as a pretend player.
http.listen(port, 'localhost', () => console.log(`Player website: http://localhost:${port}`));
