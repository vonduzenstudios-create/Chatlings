import { randomBytes } from 'node:crypto';

export interface Config {
  /** Only this computer can open the site, and anyone who can may open any character by its chat name. */
  local: boolean;
  port: number;
  /** Where players reach the site, with no trailing slash. */
  siteUrl: string;
  /** Signs the sign-in cookies. Changing it signs everyone out. */
  sessionSecret: string;
  /** From the Twitch developer console. Null when trying the site out. */
  twitch: { clientId: string; clientSecret: string } | null;
  channelUrl: string | null;
}

/** Reads the settings, which website/README.md explains. Without SITE_URL, the site is for this computer only. */
export function readConfig(env: Record<string, string | undefined>): Config {
  const need = (name: string) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`The player website needs ${name} to be set.`);
    return value;
  };
  const channel = env.TWITCH_CHANNEL?.trim();
  if (channel && !/^\w{1,25}$/.test(channel)) throw new Error('TWITCH_CHANNEL should be just the channel name.');
  const channelUrl = channel ? `https://www.twitch.tv/${channel}` : null;
  const port = Number(env.WEBSITE_PORT) || 8787;

  if (!env.SITE_URL?.trim()) {
    const sessionSecret = randomBytes(32).toString('hex');
    return { local: true, port, siteUrl: `http://localhost:${port}`, sessionSecret, twitch: null, channelUrl };
  }

  const sessionSecret = need('SESSION_SECRET');
  if (sessionSecret.length < 32) throw new Error('SESSION_SECRET should be at least 32 random characters.');
  return {
    local: false,
    port,
    siteUrl: need('SITE_URL').replace(/\/+$/, ''),
    sessionSecret,
    twitch: { clientId: need('TWITCH_CLIENT_ID'), clientSecret: need('TWITCH_CLIENT_SECRET') },
    channelUrl,
  };
}
