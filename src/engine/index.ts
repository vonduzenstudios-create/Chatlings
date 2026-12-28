import type { ChatSource, StreamSource, StreamState, TickerLine, TownApi } from '../shared';
import { Schedule } from './sim/events';
import { Sim } from './sim/sim';

/** The running town, as the rest of the game sees it. */
export class Engine implements StreamSource {
  readonly sim = new Sim({ seed: Date.now() });
  readonly town: TownApi = {
    profile: (id) => this.sim.profile(id),
    profileOfUser: (userId) => this.sim.profileOfUser(userId),
    equip: (id, slot, item) => this.sim.equip(id, slot, item),
    onScreen: () => ({ main: this.main.tags.map((t) => t.id), alt: this.alt.tags.map((t) => t.id) }),
  };
  private main: StreamState['main'] = { shot: 0, place: 'Town square', caption: '', tags: [] };
  private alt: StreamState['alt'] = { shot: 0, place: 'The pier', caption: '', tags: [] };

  constructor(private chat: ChatSource) {}

  /** Move the town on by some seconds of game time. */
  tick(dt: number) {
    for (const m of this.chat.drain()) this.sim.hear(m);
    this.sim.tick(dt);
  }

  nextTickerLine(): TickerLine | null { return this.sim.ticker.next(this.sim.time); }

  state(): StreamState {
    const { time, schedule, characters } = this.sim;
    const { live } = schedule;
    const players = characters.filter((c) => c.userId);
    return {
      time,
      dayTime: (0.35 + time / 960) % 1,
      main: this.main,
      alt: this.alt,
      upcoming: schedule.upcoming.map((e) => ({ name: e.def.name, command: e.def.command, startsIn: Math.max(0, e.start - time) })),
      live: live && {
        name: live.def.name, command: live.def.command, endsIn: Math.max(0, live.end - time),
        scores: Schedule.ranking(live).slice(0, 10).map(([id, n]) => ({ name: characters[id].name, player: !!characters[id].userId, score: live.def.score(n) })),
      },
      population: { residents: characters.length - players.length, players: players.length, asleep: players.filter((c) => c.asleep).length },
    };
  }
}
