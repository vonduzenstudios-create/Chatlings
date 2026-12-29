import type { Appearance, ItemId, Slot } from '../../../src/shared';
import type { CharacterView, Contact, ChangeReply, Session } from '../../shared/api';

export interface Watcher {
  /** Null while there is no such character. */
  onCharacter(character: CharacterView | null): void;
  /** The town keeps characters private, so only their own player can see them. */
  onPrivate(): void;
  onContact(contact: Contact): void;
  /** The sign-in ran out. */
  onSignedOut(): void;
}

/** Where a code stands. `closed` means the town is not running, so nobody is reading chat. */
export type CodeState = 'waiting' | 'closed' | 'lost' | 'too-many' | 'no-such-character';

export interface CodeAsker {
  /** The code to show now, once there is one. Another one comes when it runs out. */
  onCode(code: string | null, state: CodeState): void;
  /** The player typed it, so there is a session now. */
  onOpened(): void;
}

/** Where the page gets its data. */
export interface Backend {
  session(): Promise<Session>;
  /** Whether this page shows a code already for the character with that name. */
  hasCode(name: string): boolean;
  /** Gets a code for the player of that character to type in chat, and waits until they have. Returns a function that stops waiting. */
  askCode(name: string, asker: CodeAsker): () => void;
  signInAsDemo(userId: string): Promise<void>;
  /** Resolves to false when nobody in town has that name. Rejects when the server can't be reached. */
  signInByName(name: string): Promise<boolean>;
  /** `everywhere` also closes the character on every other page that has it open. */
  signOut(everywhere?: boolean): Promise<void>;
  /** Rejects when the server can't be reached. */
  equip(slot: Slot, item: ItemId | null): Promise<ChangeReply>;
  /** Rejects when the server can't be reached. */
  restyle(part: keyof Appearance, value: string): Promise<ChangeReply>;
  /** Follows the player's own character, or somebody else's by name. Returns a function that stops watching. */
  watch(watcher: Watcher, name?: string): () => void;
}
