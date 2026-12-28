import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { TownApi } from '../../src/shared';
import { createApp } from './app';
import { readConfig } from './config';

/** Serves the player website for a running town. Build the page first, with `npm run build:website`. */
export function startWebsite(town: TownApi, env: Record<string, string | undefined> = process.env): Server {
  const config = readConfig(env);
  const webRoot = fileURLToPath(new URL('../dist/site', import.meta.url));
  return createServer(createApp({ config, town, webRoot })).listen(config.port, () => {
    console.log(`Player website: ${config.siteUrl}`);
  });
}
