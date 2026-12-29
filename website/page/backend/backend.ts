import type { Appearance, ItemId, PetKind, Slot } from '../../../src/shared';
import type { CharacterView, Contact, ChangeReply, Session } from '../../shared/api';

export interface Watcher {
  /** Null while the player has no character yet. */
  onCharacter(character: CharacterView | null): void;
  onContact(contact: Contact): void;
  /** The sign-in ran out. */
  onSignedOut(): void;
}

/** Where the page gets its data. */
export interface Backend {
  session(): Promise<Session>;
  /** Leaves the page for Twitch, which sends the player back signed in. */
  signIn(): Promise<void>;
  signInAsDemo(userId: string): Promise<void>;
  /** Resolves to false when nobody in town has that name. Rejects when the server can't be reached. */
  signInByName(name: string): Promise<boolean>;
  signOut(): Promise<void>;
  /** Rejects when the server can't be reached. */
  equip(slot: Slot, item: ItemId | null): Promise<ChangeReply>;
  /** Rejects when the server can't be reached. */
  restyle(part: keyof Appearance, value: string): Promise<ChangeReply>;
  /** Rejects when the server can't be reached. */
  follow(pet: PetKind | null): Promise<ChangeReply>;
  /** Returns a function that stops watching. */
  watch(watcher: Watcher): () => void;
}
