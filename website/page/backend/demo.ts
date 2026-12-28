import type { ItemId, Slot } from '../../../src/shared';
import { dress, viewOf, type EquipReply, type Session } from '../../shared/api';
import { DEMO_PLAYERS, DemoTown } from '../../shared/demoTown';
import type { Backend, Watcher } from './backend';

/** Runs the pretend town inside the page. */
export class DemoBackend implements Backend {
  readonly signInUrl = '';
  private town = new DemoTown();
  private userId: string | null = null;

  constructor() {
    setInterval(() => this.town.tick(1), 1000);
  }

  async session(): Promise<Session> {
    const name = DEMO_PLAYERS.find((p) => p.userId === this.userId)?.name ?? null;
    return { name, demoPlayers: DEMO_PLAYERS, channelUrl: null };
  }

  async signInAsDemo(userId: string): Promise<void> {
    this.userId = userId;
  }

  async signOut(): Promise<void> {
    this.userId = null;
  }

  async equip(slot: Slot, item: ItemId | null): Promise<EquipReply> {
    return dress(this.town, this.userId!, slot, item);
  }

  watch({ onCharacter, onConnection }: Watcher): () => void {
    const send = () => onCharacter(viewOf(this.town, this.userId!));
    send();
    onConnection(true);
    const timer = setInterval(send, 2000);
    return () => clearInterval(timer);
  }
}
