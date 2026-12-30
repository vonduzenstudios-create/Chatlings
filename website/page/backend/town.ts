import type { Appearance, ItemId, Slot, TownApi } from '../../../src/shared';
import { dress, restyle, viewOf, type ChangeReply, type Session } from '../../shared/api';
import type { Backend, Watcher } from './backend';

const LOOK_EVERY = 1000;

/** For a town that runs in the same browser page. */
export abstract class TownBackend<Town extends TownApi = TownApi> implements Backend {
  constructor(protected town: Town, protected userId: string | null) {}

  abstract session(): Promise<Session>;

  hasCode(): boolean {
    return false;
  }

  askCode(): () => void {
    return () => {};
  }

  async signInAsDemo(userId: string): Promise<void> {
    this.userId = userId;
  }

  async signInByName(): Promise<boolean> {
    return false;
  }

  async signOut(): Promise<void> {
    this.userId = null;
  }

  async equip(slot: Slot, item: ItemId | null): Promise<ChangeReply> {
    return dress(this.town, this.userId!, slot, item);
  }

  async restyle(part: keyof Appearance, value: string): Promise<ChangeReply> {
    return restyle(this.town, this.userId!, part, value);
  }

  watch({ onCharacter, onContact }: Watcher): () => void {
    const send = () => onCharacter(viewOf(this.town, this.userId!));
    send();
    onContact('live');
    const timer = setInterval(send, LOOK_EVERY);
    return () => clearInterval(timer);
  }
}

/** One viewer's character in the town that the game beside this page is showing. */
export class GameBackend extends TownBackend {
  constructor(town: TownApi, userId: string, private name: string) {
    super(town, userId);
  }

  async session(): Promise<Session> {
    return { name: this.name, signIn: { by: 'game' }, channelUrl: null };
  }
}
