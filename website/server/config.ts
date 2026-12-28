export interface Config {
  port: number;
  /** Where players reach the site, with no trailing slash. */
  siteUrl: string;
  /** Signs the sign-in cookies. Changing it signs everyone out. */
  sessionSecret: string;
  /** From the Twitch developer console. Null only when trying the site as pretend players. */
  twitch: { clientId: string; clientSecret: string } | null;
  channelUrl: string | null;
}

/** Reads the settings for the real site. The names are explained in website/README.md. */
export function readConfig(env: Record<string, string | undefined>): Config {
  const need = (name: string) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`The player website needs ${name} to be set.`);
    return value;
  };
  const siteUrl = need('SITE_URL').replace(/\/+$/, '');
  const sessionSecret = need('SESSION_SECRET');
  if (sessionSecret.length < 32) throw new Error('SESSION_SECRET should be at least 32 random characters.');
  const channel = env.TWITCH_CHANNEL?.trim();
  if (channel && !/^\w{1,25}$/.test(channel)) throw new Error('TWITCH_CHANNEL should be just the channel name.');
  return {
    port: Number(env.WEBSITE_PORT ?? 8787),
    siteUrl,
    sessionSecret,
    twitch: { clientId: need('TWITCH_CLIENT_ID'), clientSecret: need('TWITCH_CLIENT_SECRET') },
    channelUrl: channel ? `https://www.twitch.tv/${channel}` : null,
  };
}
