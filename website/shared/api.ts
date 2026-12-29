import type { Appearance, CharacterProfile, EquipResult, FollowResult, ItemId, PetKind, RestyleResult, Slot, TownApi } from '../../src/shared';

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

/** Whether the page is hearing from the town. `closed` means the website works, but the town is not running. */
export type Contact = 'live' | 'lost' | 'closed';

/** How someone says which character is theirs. */
export type SignIn =
  | { by: 'twitch' }
  /** Pretend players to try the page as. */
  | { by: 'demo'; players: DemoPlayer[] }
  /** Typing a chat name is enough. Only while nobody but the streamer can open the page. */
  | { by: 'name' }
  /** The page is open beside the game, which already knows who is chatting. */
  | { by: 'game' };

export interface Session {
  /** Who is signed in, or null. */
  name: string | null;
  signIn: SignIn;
  /** The channel's address on Twitch, once there is one. */
  channelUrl: string | null;
}

export type ChangeReply =
  | { ok: true; character: CharacterView }
  | { ok: false; reason: Extract<EquipResult | RestyleResult | FollowResult, { ok: false }>['reason'] | 'town-closed' };

export function viewOf(town: TownApi, userId: string): CharacterView | null {
  const profile = town.profileOfUser(userId);
  if (!profile) return null;
  const { main, alt } = town.onScreen();
  return { ...profile, camera: main.includes(profile.id) ? 'main' : alt.includes(profile.id) ? 'alt' : null };
}

export const dress = (town: TownApi, userId: string, slot: Slot, item: ItemId | null) =>
  change(town, userId, (id) => town.equip(id, slot, item));

export const restyle = (town: TownApi, userId: string, part: keyof Appearance, value: string) =>
  change(town, userId, (id) => town.restyle(id, part, value));

/** Which pet goes along with them, or null for none. */
export const follow = (town: TownApi, userId: string, pet: PetKind | null) =>
  change(town, userId, (id) => town.follow(id, pet));

function change(town: TownApi, userId: string, make: (id: number) => EquipResult | RestyleResult | FollowResult): ChangeReply {
  const id = town.profileOfUser(userId)?.id;
  if (id === undefined) return { ok: false, reason: 'no-such-character' };
  const result = make(id);
  return result.ok ? { ok: true, character: viewOf(town, userId)! } : result;
}
