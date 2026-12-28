import type { ItemId, Slot } from '../../../src/shared';
import type { CharacterView, EquipReply, Session } from '../../shared/api';

export interface Watcher {
  /** Null while the player has no character yet. */
  onCharacter(character: CharacterView | null): void;
  onConnection(connected: boolean): void;
  /** The sign-in ran out. */
  onSignedOut(): void;
}

/** Where the page gets its data. */
export interface Backend {
  session(): Promise<Session>;
  /** The address that starts a Twitch sign-in. */
  readonly signInUrl: string;
  signInAsDemo(userId: string): Promise<void>;
  /** Resolves to false when nobody in town has that name. Rejects when the server can't be reached. */
  signInByName(name: string): Promise<boolean>;
  signOut(): Promise<void>;
  /** Rejects when the server can't be reached. */
  equip(slot: Slot, item: ItemId | null): Promise<EquipReply>;
  /** Returns a function that stops watching. */
  watch(watcher: Watcher): () => void;
}
