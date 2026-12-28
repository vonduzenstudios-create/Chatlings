import type { TownApi } from '../../src/shared';
import type { TwitchUser } from './twitch';

/** Finds a player by their name in chat, in any mix of capitals and with or without an @. */
export function playerNamed(town: TownApi, name: string): TwitchUser | null {
  const wanted = name.trim().replace(/^@/, '').toLowerCase();
  // Characters are numbered from 0 without gaps, and none ever leaves.
  for (let id = 0; ; id++) {
    const profile = town.profile(id);
    if (!profile) return null;
    if (profile.userId !== null && profile.name.toLowerCase() === wanted) return { id: profile.userId, name: profile.name };
  }
}
