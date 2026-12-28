import type { Session } from '../../shared/api';
import { DEMO_PLAYERS, DemoTown } from '../../shared/demoTown';
import { TownBackend } from './town';

/** Runs the pretend town inside the page. */
export class DemoBackend extends TownBackend<DemoTown> {
  constructor() {
    super(new DemoTown(), null);
    setInterval(() => this.town.tick(1), 1000);
  }

  async session(): Promise<Session> {
    const name = DEMO_PLAYERS.find((p) => p.userId === this.userId)?.name ?? null;
    return { name, signIn: { by: 'demo', players: DEMO_PLAYERS }, channelUrl: null };
  }
}
