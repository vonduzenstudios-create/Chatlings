import { FIGHT_STYLES, type BrawlFighter, type BrawlState, type MobTeam } from '../../shared';
import { el, setText } from '../dom';
import { count } from '../format';
import { LevelBadge } from './levelBadge';

/** Seconds that each large call stays up, from the moment its part begins. */
const TOPIC = { from: 0.7, to: 4.6 };
const FIGHT = 1.1;
const KNOCKOUT = 1.6;
/** On the clock while the two square up. A mob battle may take longer. */
const FULL_TIME = 60, MOB_TIME = 90;
/** Seconds that the name of a move stays up. */
const MOVE_SHOWS = 1.7;
/** A bar turns red below this. */
const LOW = 0.3;

interface Call { kind: 'topic' | 'fight' | 'out' | 'winner'; text: string; note: string }

/** The words across the picture, `since` seconds into this part of the fight. `sawStart` is false when we cut to it half-way. */
export function callFor(b: BrawlState, since: number, sawStart: boolean): Call | null {
  switch (b.phase) {
    case 'face-off': return since > TOPIC.from && since < TOPIC.to ? { kind: 'topic', text: capital(b.about), note: b.mobs ? 'Mob battle over' : 'What it’s about' } : null;
    case 'fight': return sawStart && since < FIGHT ? { kind: 'fight', text: 'Fight!', note: '' } : null;
    case 'over': {
      if (since < KNOCKOUT) return { kind: 'out', text: 'K.O.', note: '' };
      const { name } = b.fighters[b.winner ?? 0];
      return { kind: 'winner', text: `${name} wins`, note: b.taken ? `And takes ${b.taken === 1 ? 'a coin' : `${count(b.taken)} coins`}` : '' };
    }
  }
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The orbs in the order they are thrown: a full one still has its mob in it or beside it, and an empty one has lost it. */
class Orbs {
  readonly node = el('span', 'br-orbs');
  private key = '';

  update({ team, now }: MobTeam) {
    const key = team.map((health, i) => (health <= 0 ? 'is-spent' : i === now ? 'is-now' : '')).join();
    if (key === this.key) return;
    this.key = key;
    this.node.replaceChildren(...key.split(',').map((state) => el('span', `br-orb ${state}`)));
  }
}

/** One fighter's half of the top of the picture. The right one is the mirror image of the left. */
class Side {
  private readonly lost = el('div', 'br-lost');
  private readonly fill = el('div', 'br-fill');
  private readonly dot = el('span', 'tag-dot');
  private readonly badge = new LevelBadge(1);
  private readonly name = el('span', 'br-name');
  private readonly style = el('span', 'br-style');
  private readonly numbers = [el('span', 'br-number'), el('span', 'br-number'), el('span', 'br-number')];
  private readonly stats: HTMLElement;
  private readonly orbs = new Orbs();
  private readonly mobName = el('span', 'br-mob-name');
  private readonly mobKind = el('span', 'br-label');
  private readonly mobNumbers = [el('span', 'br-number'), el('span', 'br-number')];
  private readonly mob = el('div', 'br-mob', this.orbs.node, this.mobName, this.mobKind);
  private readonly mobStats: HTMLElement;
  private readonly move = el('div', 'br-move');
  readonly node: HTMLElement;

  constructor(side: 'left' | 'right') {
    const stats = ['Self-defense', 'Toughness', 'Fights won'].map((label, i) => el('span', 'br-stat', el('span', 'br-label', label), this.numbers[i]));
    this.stats = el('div', 'br-stats', ...stats);
    this.mobStats = el('div', 'br-stats', ...['Taming', 'Mob battles won'].map((label, i) => el('span', 'br-stat', el('span', 'br-label', label), this.mobNumbers[i])));
    this.node = el(
      'div', `br-side is-${side}`,
      el('div', 'br-bar', this.lost, this.fill),
      el('div', 'br-plate', el('div', 'br-who', this.badge.node, this.dot, this.name, this.style), this.mob, this.stats, this.mobStats),
      this.move,
    );
  }

  /** `fresh` when these are different people, so that nothing should slide. `m` are their mobs, if those do the fighting. */
  update(f: BrawlFighter, fresh: boolean, m: MobTeam | null) {
    this.stats.hidden = !!m;
    this.mob.hidden = this.mobStats.hidden = !m;
    if (m) {
      this.orbs.update(m);
      setText(this.mobName, m.name);
      setText(this.mobKind, `${m.grade} ${m.kind}`);
      [m.taming, m.won].forEach((n, i) => setText(this.mobNumbers[i], count(n)));
    }
    this.node.classList.toggle('is-fresh', fresh);
    this.node.classList.toggle('is-player', f.player);
    this.node.classList.toggle('is-low', f.health < LOW);
    for (const bar of [this.lost, this.fill]) bar.style.transform = `scaleX(${f.health.toFixed(3)})`;
    this.dot.hidden = !f.player || !f.color;
    this.dot.style.backgroundColor = f.color ?? '';
    this.badge.show(f.level, !fresh);
    setText(this.name, f.name);
    setText(this.style, FIGHT_STYLES[f.style].name);
    this.style.hidden = !!m;
    [f.selfDefense, f.toughness, f.won].forEach((n, i) => setText(this.numbers[i], count(n)));
  }

  call(text: string) {
    this.move.classList.toggle('is-on', text !== '');
    if (text) setText(this.move, text);
  }
}

/** A street fight, shown like a fighting game: health along the top, a clock between them, and large calls. */
export class BrawlPanel {
  private readonly left = new Side('left');
  private readonly right = new Side('right');
  private readonly clock = el('div', 'br-clock', String(FULL_TIME));
  private readonly text = el('span', 'br-call-text');
  private readonly note = el('span', 'br-call-note');
  private readonly call = el('div', 'br-call', this.text, this.note);
  private readonly top = el('div', 'br-top', this.left.node, this.clock, this.right.node);
  private readonly node = el('div', 'brawl', this.top, this.call);
  private id = -1;
  private phase: BrawlState['phase'] | null = null;
  private since = 0;
  private sawStart = false;
  private called = '';
  private moved = 0;
  private moving = Infinity;

  constructor(root: HTMLElement) {
    this.node.hidden = true;
    root.append(this.node);
  }

  /** The height that the bars and names cover, so that name tags can keep clear. 0 when there is no fight. */
  get height(): number { return this.node.hidden ? 0 : this.top.offsetHeight; }

  /** Whether words are up at the bottom of the picture, where the caption would be in their way. */
  update(b: BrawlState | null, dtMs: number): boolean {
    this.node.hidden = !b;
    if (!b) {
      this.id = -1;
      this.show(null);
      return false;
    }
    const fresh = b.id !== this.id;
    if (fresh || b.phase !== this.phase) {
      this.sawStart = !fresh;
      this.id = b.id;
      this.phase = b.phase;
      this.since = 0;
      if (b.phase === 'face-off') setText(this.clock, String(b.mobs ? MOB_TIME : FULL_TIME));
    } else this.since += dtMs / 1000;
    this.left.update(b.fighters[0], fresh, b.mobs && b.mobs.teams[0]);
    this.right.update(b.fighters[1], fresh, b.mobs && b.mobs.teams[1]);
    this.callMove(b, dtMs);
    if (b.left !== null) setText(this.clock, String(Math.ceil(b.left)));
    const call = callFor(b, this.since, this.sawStart);
    this.show(call);
    return call?.kind === 'topic' || call?.kind === 'winner';
  }

  /** What a mob is up to, under the name of its owner. */
  private callMove({ mobs, phase }: BrawlState, dtMs: number) {
    const move = mobs?.move;
    if (move && move.id !== this.moved) {
      this.moved = move.id;
      this.moving = 0;
    } else this.moving += dtMs / 1000;
    const text = move && phase === 'fight' && this.moving < MOVE_SHOWS ? (move.missed ? `${move.name} missed` : move.name) : '';
    this.left.call(move?.side === 0 ? text : '');
    this.right.call(move?.side === 1 ? text : '');
  }

  private show(call: Call | null): void {
    const key = call ? `${this.id} ${call.kind}` : '';
    if (key === this.called) return;
    this.called = key;
    this.call.className = call ? `br-call is-${call.kind}` : 'br-call';
    if (!call) return;
    setText(this.text, call.text);
    setText(this.note, call.note);
    this.note.hidden = !call.note;
  }
}
