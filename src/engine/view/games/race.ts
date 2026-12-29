import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import type { RaceFacts } from '../../games/race/race';
import { LAP } from '../../run/track';
import type { Audience } from '../audience';
import { Stadium, type StadiumEvent } from '../stadium';
import type { GameView } from './index';

/** The town race fills the stadium. The runners themselves are drawn like everybody else. */
export class RaceView implements GameView {
  private stadium: Stadium;
  readonly object;

  constructor(audience: Audience) {
    this.stadium = new Stadium(audience);
    this.object = this.stadium.object;
  }

  update(_dt: number, time: number, game: GameStatus | null, people: readonly Person[], night: number) {
    this.stadium.update(time, night, game && this.event(time, game, people));
  }

  /** They warm up for the start, watch the board while the field is away, and are on their feet for the finish. */
  private event(time: number, game: GameStatus, people: readonly Person[]): StadiumEvent {
    const facts = game.facts as RaceFacts | null | undefined, at = `${game.entered.toLocaleString('en')} at the start`;
    if (!facts) return { mood: 0.18, lines: ['TOWN RACE', at] };
    const { goAt, lead, wonAt, front } = facts, left = LAP - lead;
    if (time < goAt) return { mood: 0.3 + 0.35 * Math.max(0, 1 - (goAt - time) / 6), lines: ['TOWN RACE', time > goAt - 3 ? `Starts in ${Math.ceil(goAt - time)}` : at] };
    return {
      mood: wonAt !== null ? (time < wonAt + 14 ? 1 : 0.5) : Math.max(0.16, 1 - (time - goAt) / 9, left < 130 ? 1 - left / 260 : 0),
      lines: [wonAt !== null ? 'FINISH' : `${Math.ceil(left / 10) * 10} m`, ...front.map((id, i) => `${i + 1}  ${people[id]?.name ?? ''}`)],
      racing: true,
    };
  }
}
