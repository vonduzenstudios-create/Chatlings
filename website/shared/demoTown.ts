import { Sim } from '../../src/engine/sim/sim';
import type { Character } from '../../src/engine/sim/character';
import { xpFromSkills } from '../../src/engine/sim/skills';
import type { CommandName, ItemId, Materials, Skill, TownApi } from '../../src/shared';
import type { DemoPlayer } from './api';

const HOUR = 3600;
const DAY = 24 * HOUR;

export const DEMO_PLAYERS: DemoPlayer[] = [
  { userId: 'demo-jorm', name: 'Jorm', about: 'Fishing, with a wardrobe to try on' },
  { userId: 'demo-kiki', name: 'KikiPlays', about: 'Fast asleep, holding a Legendary' },
  { userId: 'demo-tavi', name: 'Tavi', about: 'Born a few minutes ago' },
  { userId: 'demo-new', name: 'NewViewer', about: 'Has not typed !birth yet' },
];

/** A real simulated town with a few pretend players, for trying the page without Twitch or the stream. */
export class DemoTown implements TownApi {
  private sim = new Sim({ seed: 7 });
  private waitingFor = 0;

  constructor() {
    const { sim } = this;
    const jorm = this.say('demo-jorm', 'birth');
    this.say('demo-jorm', 'fish');
    history(jorm, {
      age: 19 * DAY, coins: 35, banked: 1240,
      temperament: { bold: -56, patient: 72, kind: 22, sociable: -24 },
      skills: { Fishing: 249, Taming: 118, Toughness: 27, 'Self-defense': 54 },
      materials: { 'pine-log': 38, 'oak-log': 12, 'elder-log': 1 },
      owned: ['straw-hat', 'rain-hat', 'captains-cap', 'top-hat', 'sailor-shirt', 'puffy-vest', 'long-coat', 'fishing-waders', 'striped-trousers', 'kilt', 'rubber-boots', 'bunny-slippers', 'roller-skates', 'fishing-creel', 'parrot', 'butterfly-wings', 'frying-pan', 'rubber-chicken', 'umbrella'],
    });
    jorm.tools = { rod: { kind: 'rod', metal: 'silver', fine: true, maker: 'Fern' }, axe: { kind: 'axe', metal: 'iron', fine: false, maker: 'Jorm' } };
    jorm.makers = { 'frying-pan': 'Jorm' };
    jorm.medals = { gold: 1, silver: 3, bronze: 4 };
    jorm.faith = 'duck';
    jorm.prayers = 23;
    jorm.gear.hat = 'rain-hat';
    jorm.chosen.add('hat').add('top');
    jorm.fed = 0.24;
    jorm.mobs = [{ kind: 'croakle', name: 'Pickle', look: 1 }, { kind: 'boltbeard', name: 'Kevin', look: 1 }, { kind: 'cinderpug', name: 'Marmalade', look: 0 }];
    jorm.fedUntil = sim.time + 30 * 60;
    // Most of the way to Fishing 250, so visitors see a point arrive.
    jorm.progress.Fishing = 5.5;

    const kiki = this.say('demo-kiki', 'birth');
    history(kiki, {
      age: 74 * DAY, coins: 0, banked: 18_455,
      temperament: { bold: 62, patient: -30, kind: -60, sociable: 80 },
      skills: { Fishing: 377, Toughness: 131, 'Self-defense': 262 },
      owned: ['wool-cap', 'party-hat', 'captains-cap', 'sailor-shirt', 'long-coat', 'crown', 'gilded-trousers', 'moon-boots', 'starry-cape', 'tide-hook', 'katana'],
    });
    kiki.medals = { gold: 12, silver: 0, bronze: 5 };
    kiki.gear.top = 'long-coat';
    kiki.mobs = [{ kind: 'auroryx', name: 'Duchess', look: 0 }];
    kiki.gear.held = 'tide-hook';
    kiki.chosen.add('hat').add('top').add('held');
    this.say('demo-kiki', 'train');

    const [ana, pike] = sim.characters;
    for (let i = 0; i < 4; i++) this.settle(jorm, ana!, 'chat');
    for (let i = 0; i < 3; i++) this.settle(jorm, pike!, 'argue');

    sim.tick(4 * 60);
    this.say('demo-tavi', 'birth');
    sim.tick(6 * 60);
    kiki.awakeUntil = 0;
    this.say('demo-jorm', 'fish');
    sim.tick(2 * 60);
  }

  /** Moves the town on by some seconds. */
  tick(seconds: number): void {
    this.sim.tick(seconds);
    // The pretend players keep chatting, so nobody but Kiki ever dozes off.
    for (const id of ['demo-jorm', 'demo-tavi']) {
      const c = this.sim.byUser.get(id)!;
      if (c.awakeUntil - this.sim.time < 5 * 60) this.say(id, null);
    }
  }

  profile(id: number) {
    return this.sim.profile(id);
  }

  profileOfUser(userId: string) {
    // NewViewer types !birth a few looks after someone opens their page.
    if (userId === 'demo-new' && !this.sim.byUser.has(userId) && ++this.waitingFor > 5) this.say(userId, 'birth');
    return this.sim.profileOfUser(userId);
  }

  equip(...args: Parameters<TownApi['equip']>) {
    return this.sim.equip(...args);
  }

  restyle(...args: Parameters<TownApi['restyle']>) {
    return this.sim.restyle(...args);
  }

  onScreen() {
    const jorm = this.sim.byUser.get('demo-jorm')!;
    return { main: [], alt: Math.floor(this.sim.time / 25) % 2 === 0 ? [jorm.id] : [] };
  }

  private say(userId: string, command: CommandName | null): Character {
    const { name } = DEMO_PLAYERS.find((p) => p.userId === userId)!;
    return this.sim.hear({ userId, name, color: null, command })!;
  }

  /** Lets two people have one conversation or argument, whatever they were doing. */
  private settle(a: Character, b: Character, kind: 'chat' | 'argue'): void {
    const until = this.sim.time;
    a.social = { kind, other: b.id, until };
    b.social = { kind, other: a.id, until };
    this.sim.tick(0.1);
  }
}

interface Past {
  age: number;
  coins: number;
  banked: number;
  temperament: Character['temperament'];
  skills: Partial<Record<Skill, number>>;
  owned: ItemId[];
  materials?: Materials;
}

function history(c: Character, past: Past): void {
  c.bornAt -= past.age;
  for (const entry of c.diary) entry.at -= past.age;
  c.coins = past.coins;
  c.banked = past.banked;
  c.temperament = past.temperament;
  c.skills = past.skills;
  c.xp = xpFromSkills(c);
  c.owned = new Set(past.owned);
  c.materials = { ...past.materials };
}
