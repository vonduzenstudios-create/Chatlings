import { SHIP } from '../engine/arena/battle';
import type { Scene } from '../engine';
import type { Moment } from '../engine/sim/sim';
import { ITEMS } from '../shared';
import { DEFAULT_MIX, parseMix, type Mix } from './mix';
import { Desk } from './desk';
import { brawlOf, HUSH, Jukebox, moodOf } from './jukebox';
import { BeastSounds } from './beast';
import { ChairsMusic } from './chairs';
import { CheeseSounds } from './cheese';
import { GauntletSounds } from './gauntlet';
import { StatuesSounds } from './statues';
import { HideMusic } from './hide';
import { IceSounds } from './ice';
import { PullSounds } from './pull';
import { CookoffSounds } from './cookoff';
import { SkateSounds } from './skate';
import { FairSounds } from './fair';
import { SeaSounds } from './sea';
import { FallenSounds } from './fallen';
import { PaintballSounds } from './paintball';
import { BullSounds } from './bulls';
import { TomatoSounds } from './tomato';
import { RaceSounds } from './race';
import { mountMixPanel } from './panel';
import { TownSounds } from './town';
import { TriathlonSounds } from './triathlon';
import type { StingerId } from './band/tunes';

/**
 * Everything the stream can hear. Give it the scene once a frame.
 *
 * OBS lets pages make sound straight away. Other browsers wait for the first click or key press,
 * so a page opened just to look at the town stays silent until somebody touches it.
 */

const STORAGE_KEY = 'tpl.sound';
/** How long a moment can wait for the camera to turn to it, in real seconds. */
const FRESH = 8;
/** The countdown can be heard for this many seconds. */
const TICKS = 5;

/** What people do when the scrapyard dog mustn't hear them. */
const QUIET = new Set<Scene['people'][number]['pose']>(['sneak', 'freeze', 'hide', 'box', 'stalk', 'hold-still']);

export class Sound {
  readonly ctx = new AudioContext({ latencyHint: 'playback' });
  mix: Mix;
  muted = false;
  private desk: Desk;
  private jukebox: Jukebox;
  private town: TownSounds;
  private chairs: ChairsMusic;
  private ice: IceSounds;
  private beast: BeastSounds;
  private gauntlet: GauntletSounds;
  private hide: HideMusic;
  private cheese: CheeseSounds;
  private statues: StatuesSounds;
  private sea: SeaSounds;
  private fair: FairSounds;
  private race: RaceSounds;
  private triathlon: TriathlonSounds;
  private paintball: PaintballSounds;
  private fallen: FallenSounds;
  private bulls: BullSounds;
  private tomato: TomatoSounds;
  private pull: PullSounds;
  private skate: SkateSounds;
  private cookoff: CookoffSounds;
  private waiting: { moment: Moment; since: number }[] = [];
  private now = 0;
  private shot = -1;
  private event: { startsAt: number; left: number } | null = null;
  private phase: string | null = null;
  private lastTwo = false;
  private barkingAt: number | null = null;
  private steps = 0;
  private hushedAt = -Infinity;
  private brawl: { id: number; phase: string } | null = null;
  private rests = new Map<string, number>();
  private timer: number;

  constructor() {
    this.mix = savedMix();
    this.desk = new Desk(this.ctx, this.mix);
    this.jukebox = new Jukebox(this.desk);
    this.town = new TownSounds(this.desk, () => this.tiptoe());
    this.chairs = new ChairsMusic(this.jukebox, this.town);
    this.ice = new IceSounds(this.desk, this.town);
    this.beast = new BeastSounds(this.desk, this.jukebox, this.town);
    this.gauntlet = new GauntletSounds(this.jukebox, this.town);
    this.hide = new HideMusic(this.desk, this.jukebox);
    this.cheese = new CheeseSounds(this.jukebox, this.town);
    this.statues = new StatuesSounds(this.jukebox, this.town);
    this.sea = new SeaSounds(this.desk, this.jukebox, this.town);
    this.fair = new FairSounds(this.town);
    this.race = new RaceSounds(this.jukebox, this.town);
    this.triathlon = new TriathlonSounds(this.jukebox, this.town);
    this.paintball = new PaintballSounds(this.jukebox, this.town);
    this.fallen = new FallenSounds(this.town);
    this.bulls = new BullSounds(this.jukebox, this.town);
    this.tomato = new TomatoSounds(this.desk, this.town);
    this.pull = new PullSounds(this.jukebox, this.town);
    this.skate = new SkateSounds(this.jukebox, this.town);
    this.cookoff = new CookoffSounds(this.desk, this.jukebox, this.town);
    const wake = () => void this.ctx.resume();
    wake();
    for (const kind of ['pointerdown', 'keydown'] as const) window.addEventListener(kind, wake, { capture: true });
    // The music keeps its own time, so it carries on when the picture stutters.
    this.timer = window.setInterval(() => { if (this.audible) this.jukebox.update(); }, 200);
    void this.rehearse();
  }

  /** Can anything be heard at all right now? */
  get audible() { return this.ctx.state === 'running'; }
  /** The tune that is playing. */
  get title() { return this.jukebox.title; }

  private async rehearse() {
    try {
      await this.jukebox.rehearse(['eventStart', 'winner', 'Common', 'Uncommon', 'level', 'Rare', 'born', 'Epic', 'Legendary', 'arenaCall', 'lastTwo', 'brawlWon', 'strike', 'spotted', 'dish', 'forge', 'found']);
    } catch (error) {
      console.warn('The fanfares could not be loaded', error);
    }
    // The ones that everything else can wait for.
    await this.town.rehearse(['trainWhistle', 'stone', 'grass', 'sand', 'wood', 'post', 'swish', 'dive', 'arrive', 'land', 'cheer', 'smallCheer', 'rocket', 'burst', 'splash', 'punch', 'kick', 'beamUp', 'bonk', 'clang', 'ringBell', 'haymaker', 'gasp', 'dogBark', 'creak', 'treeFall', 'giantFall', 'bolt', 'iceShelf', 'frost', 'iceBreak', 'trapdoor', 'sling', 'chair', 'wheelHit', 'wheelThud', 'wheelTopples', 'trapSnap', 'beastStomp', 'beastStep', 'beastRoar', 'beastFalls', 'beastHurt', 'beastSwipe', 'cannon', 'smash', 'armSlam', 'plunge', 'krakenCall', 'slipway', 'shipBell', 'wallop', 'boing', 'slap', 'machines', 'summitBell', 'paintGun', 'paintHit', 'paintMiss', 'paintPop', 'airHorn', 'comeApart', 'comeTogether', 'heave', 'squelch', 'mudSplash', 'boardLands', 'boardClatter', 'tapCreak', 'gurgle', 'pipePop', 'foamPlop', 'verdict', 'lid', 'snakes', 'glare', 'petrified', 'crumbles', 'shouts', 'serviceBell']);
  }

  setMix(mix: Mix) {
    this.mix = mix;
    this.desk.set(this.muted ? { ...mix, all: 0 } : mix);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mix));
    } catch {
      // Private windows may refuse storage. The volumes still apply until reload.
    }
  }

  mute(muted = !this.muted) {
    this.muted = muted;
    this.setMix(this.mix);
  }

  update(scene: Scene, dt: number) {
    // Nothing should pile up while nobody can hear it.
    if (!this.audible) return;
    this.now += dt;
    this.countdown(scene);
    this.battle(scene);
    this.streetFight(scene);
    this.scrapyard(scene);
    this.fireworks(scene);
    this.moments(scene);
    this.jukebox.set(moodOf(scene), scene.night);
    this.chairs.update(scene);
    this.ice.update(scene);
    this.beast.update(scene);
    this.hide.update(scene);
    this.cheese.update(scene);
    this.statues.update(scene);
    this.sea.update(scene);
    this.fair.update(scene);
    this.race.update(scene);
    this.triathlon.update(scene);
    this.paintball.update(scene);
    this.fallen.update(scene, dt);
    this.bulls.update(scene);
    this.gauntlet.update(scene);
    this.tomato.update(scene);
    this.pull.update(scene);
    this.skate.update(scene);
    this.cookoff.update(scene);
    this.town.update(scene, dt);
  }

  stop() {
    clearInterval(this.timer);
    this.town.stop();
    void this.ctx.close();
  }

  private rested(what: string, seconds: number): boolean {
    if ((this.rests.get(what) ?? 0) > this.now) return false;
    this.rests.set(what, this.now + seconds);
    return true;
  }

  // --- Events -------------------------------------------------------------

  /** A long fall out of the sky, a tick for each of the last seconds, and a fanfare as it begins. */
  private countdown({ status, time }: Scene) {
    const { event, battle, live } = status;
    if (!event) { this.event = null; return; }
    const left = event.startsAt - time;
    const before = this.event?.startsAt === event.startsAt ? this.event.left : null;
    this.event = { startsAt: event.startsAt, left };
    // Not for a page that has only just arrived.
    if (before === null) return;
    const passed = (moment: number) => before > moment && left <= moment;
    if (passed(HUSH)) this.town.announce('dive', 0.34);
    for (let s = TICKS; s >= 1; s--) if (passed(s)) this.jukebox.drum(s <= 3 ? 'blockHigh' : 'blockLow', s <= 3 ? 0.4 : 0.26);
    if (passed(0)) {
      if (battle) {
        this.town.announce('beamUp', 0.3);
        this.jukebox.drum('taikoLow', 0.7);
      } else {
        this.jukebox.sting('eventStart');
        this.town.announce('cheer', 0.4, 0.9);
      }
    }
    // The last seconds of a contest, more quietly.
    if (live && live.endsIn > 0 && live.endsIn <= TICKS && this.rested('tick', 0.95)) this.jukebox.drum('blockLow', 0.18);
  }

  private battle({ status, time }: Scene) {
    const { battle } = status;
    const phase = battle?.phase ?? null;
    if (battle && phase !== this.phase && time - battle.phaseAt < 2) {
      if (phase === 'entries') {
        this.desk.duck(0.12, this.jukebox.sting('arenaCall') + 0.5);
        this.town.announce('thunder', 0.4);
      }
      if (phase === 'lift-off') this.town.announce('rush', 0.22, 0.8);
      if (phase === 'drop') {
        this.town.announce('rush', 0.35, 0.2);
        this.town.announce('flutter', 0.3, SHIP.arrives + 0.4);
      }
      if (phase === 'fight') this.jukebox.drum('crash', 0.4);
    }
    this.phase = phase;
    const lastTwo = phase === 'fight' && battle!.left === 2;
    if (lastTwo && !this.lastTwo) this.jukebox.sting('lastTwo');
    this.lastTwo = lastTwo;
  }

  /** A bell to begin with, and a knockout that nobody can miss. */
  private streetFight(scene: Scene) {
    const b = brawlOf(scene);
    const news = b && (this.brawl?.id !== b.id || this.brawl.phase !== b.phase) && scene.time - b.phaseAt < 1.5;
    this.brawl = b;
    if (!news) return;
    if (b.phase === 'face-off') this.jukebox.drum('taikoLow', 0.6);
    if (b.phase === 'fight') {
      this.town.announce('ringBell', 0.2);
      this.jukebox.drum('crash', 0.25);
    }
    if (b.phase === 'over' && b.winner !== null) {
      this.desk.duck(0, 6);
      this.town.announce('haymaker', 0.34);
      if (b.watching) this.town.announce('gasp', 0.1 + 0.2 * Math.min(1, b.watching / 12), 0.15);
      for (const wait of [0.55, 0.8, 1.05]) this.town.announce('ringBell', 0.16, wait);
      // The winner's name comes up when "K.O." has gone.
      const named = 1.7;
      this.jukebox.sting('brawlWon', 0.7, named);
      if (b.watching > 2) this.town.announce('smallCheer', 0.26, named + 0.2);
      if (b.taken) this.town.announce('coins', 0.3, named + 2);
      this.rests.set('good news', this.now + 8);
    }
  }

  // --- The scrapyard ------------------------------------------------------

  /** Whoever tiptoes past the dog brings their own music, one note to a step. */
  private tiptoe() { this.jukebox.pluck(this.steps++); }

  private scrapyard({ status: { dog }, shot, time, people }: Scene) {
    const quiet = shot.kind.startsWith('sneak') && people.some((p) => p.id === shot.subjects[0] && QUIET.has(p.pose));
    // The band holds its breath too, also while nobody dares to move.
    if (quiet && Math.abs(time - this.hushedAt) > 0.8) {
      this.hushedAt = time;
      this.desk.duck(0.08, 1.8);
    }
    const target = dog.mood === 'barking' ? dog.target : null;
    if (target !== null && target !== this.barkingAt && shot.subjects.includes(target) && time - dog.since < 1) {
      this.desk.duck(0.08, this.jukebox.sting('spotted', 0.7));
      this.steps = 0;
    }
    this.barkingAt = target;
  }

  private fireworks({ rockets, time, eye }: Scene) {
    for (const r of rockets) {
      const distance = Math.hypot(r.x - eye.x, r.y - eye.y, r.z - eye.z);
      const level = 1 / (1 + (distance / 60) ** 2);
      this.town.announce('rocket', 0.06 * level, Math.max(0, r.at - time));
      // Light arrives before sound does.
      this.town.announce('burst', 0.3 * level, Math.max(0, r.burstsAt - time) + distance / 340);
    }
  }

  // --- Moments ------------------------------------------------------------

  /** Good news gets a few notes, but only when the main camera is on the person it is about. */
  private moments({ moments, shot }: Scene) {
    for (const moment of moments) this.waiting.push({ moment, since: this.now });
    this.waiting = this.waiting.filter((w) => this.now - w.since < (w.moment.kind === 'winner' || w.moment.kind === 'built' ? 27 : FRESH));
    const fresh = shot.number !== this.shot;
    this.shot = shot.number;
    this.waiting = this.waiting.filter(({ moment, since }) => {
      // New land has the picture to itself.
      const discovery = moment.kind === 'explore' ? 'discovery' : moment.ship?.what === 'land-ho' ? 'ship-land-ho' : null;
      if (discovery) { if (shot.kind !== discovery) return true; }
      else if (!moment.subjects.every((id) => shot.subjects.includes(id))) return true;
      // The winner's fanfare comes with the winner's title, what the town has built has one too, and a birth is told from the first frame.
      if ((moment.kind === 'winner' || moment.kind === 'birth' || moment.kind === 'built') && shot.kind !== moment.kind) return true;
      if (!fresh && moment.kind === 'winner') return true;
      this.tell(moment, this.now - since);
      return false;
    });
  }

  private tell(m: Moment, late: number) {
    const sting = (id: StingerId, level = 1, wait = 0) => this.desk.duck(0.4, this.jukebox.sting(id, level, wait) + wait);
    // On a busy evening there is always somebody with good news. It should still sound like news.
    const good = (id: StingerId, level: number, wait: number) => { if (this.rested('good news', 6)) sting(id, level, wait); };
    switch (m.kind) {
      case 'winner':
      case 'built':
        this.desk.duck(0, this.jukebox.sting('winner'));
        // Nothing else over this one. They show off their prize later, and that has a fanfare of its own.
        this.rests.set('good news', this.now + 8);
        this.town.announce('cheer', 0.36, 0.3);
        this.town.announce('cheer', 0.28, 2.4);
        break;
      case 'explore':
        sting('Legendary', 0.8);
        this.town.announce('cheer', 0.3, 0.6);
        break;
      case 'ship':
        if (m.ship!.what === 'land-ho' && m.title) sting('winner', 0.8);
        break;
      case 'birth': {
        // They land four and a half seconds after they are born.
        const falling = 4.5 - late;
        if (falling > 3) this.town.announce('arrive', 0.22);
        if (falling > 0) this.town.announce('land', 0.4, falling);
        if (this.rested('born', 24)) sting('born', 0.8, Math.max(0, falling));
        break;
      }
      case 'catch':
        this.town.announce('splash', 0.4);
        good('Uncommon', 0.75, 0.5);
        break;
      case 'strike': good('strike', m.score >= 70 ? 1 : 0.8, 0.2); break;
      case 'dish': good('dish', 0.85, 0.2); break;
      case 'forge': good('forge', 0.85, 0.2); break;
      case 'loot': good(ITEMS[m.item!].grade, 0.85, 0.2); break;
      case 'level': good('level', 0.75, 0.2); break;
    }
  }
}

function savedMix(): Mix {
  try {
    return parseMix(localStorage.getItem(STORAGE_KEY));
  } catch {
    return { ...DEFAULT_MIX };
  }
}

/** Starts the sound. Press V on the page to change the volumes. */
export function createSound(): Sound {
  const sound = new Sound();
  mountMixPanel(sound);
  return sound;
}
