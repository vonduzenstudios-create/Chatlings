import type { CharacterProfile, EquipResult, ItemId, Slot, TownApi } from '../../src/shared';

/** What the server sends the page about the player's character. */
export interface CharacterView extends CharacterProfile {
  /** Which stream camera has them in shot. */
  camera: 'main' | 'alt' | null;
}

export interface DemoPlayer {
  userId: string;
  name: string;
  about: string;
}

export interface Session {
  /** Who is signed in, or null. */
  name: string | null;
  /** Pretend players to try the page as. Null on the real site, where people sign in with Twitch. */
  demoPlayers: DemoPlayer[] | null;
  /** The channel's address on Twitch, once there is one. */
  channelUrl: string | null;
}

export type EquipReply =
  | { ok: true; character: CharacterView }
  | { ok: false; reason: Extract<EquipResult, { ok: false }>['reason'] };

export function viewOf(town: TownApi, userId: string): CharacterView | null {
  const profile = town.profileOfUser(userId);
  if (!profile) return null;
  const { main, alt } = town.onScreen();
  return { ...profile, camera: main.includes(profile.id) ? 'main' : alt.includes(profile.id) ? 'alt' : null };
}

export function dress(town: TownApi, userId: string, slot: Slot, item: ItemId | null): EquipReply {
  const id = town.profileOfUser(userId)?.id;
  if (id === undefined) return { ok: false, reason: 'no-such-character' };
  const result = town.equip(id, slot, item);
  return result.ok ? { ok: true, character: viewOf(town, userId)! } : result;
}
