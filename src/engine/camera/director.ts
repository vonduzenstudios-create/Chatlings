import * as THREE from 'three';
import { BIOME_IDS, type BiomeId, ITEMS, PLACE_NAMES, type CameraInfo, type Clearing, type NameTag, type PlaceId, type Placement, type Slot } from '../../shared';
import { MODELS } from '../../models/catalogue';
import { clearingAtLens, clearingRound, fadedBy, NO_CLEARING } from '../../models/people/clearing';
import { airshipAt } from '../arena/airship';
import { ISLAND, type Bulk } from '../arena/island';
import { cupReach, roundName } from '../arena/bouts';
import { groundsAt, venueOf, type Grounds } from '../arena/venues';
import { continentOf, landAt } from '../explore/continents';
import { growthOf } from '../explore/growth';
import { goneAt } from '../heal/fallen';
import type { Spot } from '../arena/report';
import { circleAt, type Circle } from '../arena/storm';
import type { Ground } from '../brawl/ground';
import type { Deed, DeedKind } from '../scout';
import { liveliness } from '../sim/chatter';
import type { BrawlStatus, Person, TownFeed, TownStatus } from '../feed';
import { unitOf, type Seat } from '../fair/rides';
import { pick, pickWeighted } from '../sim/rng';
import { FARHAVEN_NAME } from '../sea/charts';
import type { VesselStatus } from '../sea/sea';
import { OVER as SEA_FIGHT_OVER, type FightStatus } from '../sea/fight';
import type { Moment } from '../sim/sim';
import { ON_RAY, ON_TRAIN } from '../sim/riders';
import type { Glade } from '../wilds/land';
import { RAY_LINES, rayAt, raysOn } from '../wilds/rays';
import { carAt, trainAt, trainIn } from '../sim/transit';
import { weatherAt } from '../sim/climate';
import { FARTHEST, viewIn } from '../view/sky';
import { groundHeight } from '../view/terrain';
import { byMonument } from '../sim/square';
import { clearView, type Blocker } from '../sim/world';
import { nearbyOf } from './nearby';
import { passing, type Traffic } from './passing';
import { openingPart, openingRig, type OpeningPart } from './openings';
import { pickAerial, rollingTrain } from './aerials';
import type { Landmark } from '../sim/places/landmarks';
import { Vistas } from './vistas';
import { CONTEST_CAMERAS, contestWide } from './contests';
import { Banner, readingTime, type Title } from './banner';
import { crowdShot } from './crowdShot';
import { figureOf, hiddenPart, mostHidden, TOO_MUCH } from './apart';
import { ElbowRoom } from './elbowRoom';
import { DASH, dashRig, archerRig, arenaPart, arenaRig, arenaTitle, chaseRig, duelRig, finalRig, islandRig, standsRig, type ArenaPart } from './arenaShots';
import { closeCallRig, valleyRig } from './royaleShots';
import { TOPPLES, type TreePlan } from '../sim/woodland';
import { AFTER_THE_CRASH, timberRig } from './timberShots';
import type { Climax, GameSpot, GameStatus } from '../games/game';
import { CALL, comeDown, COUNTDOWN, GAME_CAMERAS, lookRound, type GamePart } from './games';
import { brawlPart, brawlRig, LAST_BLOW as LAST_PUNCH } from './brawlShots';
import { armsInFront, deckRig, fightPart, fightRig, LAST_BLOW as LAST_BROADSIDE, sailRig, sceneRig } from './seaShots';
import { BUILT_SHOT, builtRig } from './projectShots';
import { isSneaking, sneakRig, type SneakShot } from './sneakShots';
import { isInPool, skaterRig } from './games/skate';
import { chase, facingRiders, rideRig, rideSeconds, rideShots, thrill } from './rideShots';
import { creatureWith, isTaming, tameRig, type TameShot } from './tameShots';
import { busPart, busShot, type BusPart } from './busShots';
import { backToLife, besideRay, besideTrain, bestAngle, CAMPFIRE_AT_NIGHT, escort, everyone, FACE_SHOTS, flyInto, focusOf, glide, openAir, orbit, gladeShots, PLACE_SHOTS, seesAll, sideOfTrain, STATION_WITH_TRAIN, tripod, type Pose, type Rig, type Surroundings } from './rigs';

/** Where a camera of its own can't follow anybody: other cars and cabins would get in its way. These rides have shots of their own. */
const ON_BOARD: ReadonlySet<string> = new Set([ON_TRAIN, ON_RAY]);

/**
 * Decides what the two cameras show. It works in real time, whatever speed the town runs at.
 * The main camera tells stories: a wide shot of the world, then a person or two, then the world again.
 * The other camera shows whatever the main one doesn't, and only ever cuts.
 * While an event is on, the main camera films nothing else, from its opening to its winner,
 * and the other camera keeps an eye on the rest of the town. In an arena battle it also finds other fighters.
 * Between events, a fight at sea takes the main camera from the first sight of the enemy until it is won or lost, and a street fight takes the main camera and keeps it until the winner has had their cheer.
 */

interface Shot {
  kind: string;
  subjects: number[];
  rig: Rig;
  seconds: number;
  /** How much it would take to interrupt this. */
  weight: number;
  place: (() => string);
  caption: (() => string);
  /** Which people get a name tag, by distance from the camera. */
  tagRange: number;
  /** Rests between people, seen from far away. */
  wide: boolean;
  /** Set while an event is being opened. */
  opening?: string;
  /** The street fight that this is about. */
  brawl?: number;
  /** The fight at sea that this is about. */
  sea?: number;
  /** What was going on in the arena when this began. */
  story?: string;
  /** Asked for on the admin page. */
  watch?: string;
  title?: Title;
  /** Seconds that the title stays up, if not the usual. */
  titleFor?: number;
  /** For a title that changes while the shot goes on. */
  titled?: () => Title | null;
  /** How old the shot was when it got its title, if that came later. */
  titleAt?: number;
  /** It is about to be decided, and this shows it. */
  ending?: boolean;
  /** For a picture of several people, of whom there may be fewer later on: who it is about now. */
  about?: () => number[];
}

/** Whoever can still win, best first, and the seconds until it may be over. See `Climax` in games/game.ts. */
type Ending = Climax;

interface Waiting { moment: Moment; since: number }

const MAIN = 0, ALT = 1;
const SHORTEST = 4;
const TAG_LIMIT = [14, 2];
/** How long a moment is still worth cutting to, in real seconds. */
const FRESH: Record<Moment['kind'], number> = { birth: 12, catch: 6, strike: 6, dish: 6, loot: 5, chat: 7, argue: 8, level: 6, winner: 14, timber: 2, sneak: 3, tame: 3, deliver: 5, ship: 6, run: 3, rescue: 5, forge: 6, built: 25, ride: 5, skate: 3, revive: 14, explore: 14, pray: 5 };
const INTERRUPTS = 74;
/** The first sight of a new continent happens far less often than a fight. The main camera leaves nearly anything for it, and it waits this long for its turn. */
const isNewLand = (m: Moment) => m.ship?.what === 'land-ho' && !!m.title, LAND_WAITS = 14;
/** No point in turning to a find that will be put away sooner than this. */
const SHOW_LEFT = 3.5;
/** The title makes way in time to see them put it on. */
const SHOW_TITLE_FOR = 4.5;
/** Metres that the camera flies to its next subject at most. Further than that, it cuts. */
const FLY_WITHIN = 130;
/** More people than this within 3 m is a packed place. A full dojo yard has about 13. */
const PACKED = 20;
/** A title gets out of the way of an ending after this. It lies over the part of the picture where people stand. */
const ENDING_TITLE_FOR = 3;
/** How long a winner's title stays up. */
const TITLE_FOR = 7;
/** A game's story from this score on decides something, so its title may follow another one. Every other story only gets one when there hasn't been any for a while, and only so many seconds after it happened. */
const CLIMAX = 90, STILL_NEWS = 3;
/** Share of the picture's height that a title pushes it up by. */
const TITLE_ROOM = 0.1;
const UNSEEN_MATTERS = 300;
/** Leave somebody for a scene that is this much better. */
const BETTER = 24;
/** Seconds between two fights at sea on the main camera, unless there are players in one. */
const SEA_RESTS = 420;
/** How much of the picture the kraken's arms may cover, and for how many seconds more than that. */
const ARMS_COVER = 0.12, ARMS_MOST = 0.5;
/** Real seconds between two wide shots on the main camera while no event is on: it is time for one after so many, and after so many more it can't wait for anything but a birth, a medal or a fight. */
const WIDE_AFTER = [2, 11], WIDE_OVERDUE = 30;
/** How long a wide shot stays on, at least, whatever happens elsewhere. */
const TAKE_IT_IN = 6.5;
/** Those come before any view. */
const CANT_WAIT = new Set<Moment['kind']>(['winner', 'built', 'birth', 'revive']);
/** How often a wide shot is of a ship under way, if there is one. */
const SAILS = 0.2;
/** What a ship does in each part of a voyage that is worth a picture. */
const UNDER_WAY: Partial<Record<VesselStatus['stage'], (land: string) => string>> = {
  crossing: () => `is on its way to ${FARHAVEN_NAME}`, returning: () => 'is sailing home', venturing: () => 'is on its way to the edge of the map',
  'open-sea': () => 'is out where no map goes', nearing: (land) => `is closing in on ${land}`, departing: (land) => `is leaving ${land}`,
};
/** How often it is of a train on the rollercoaster. */
const THRILLS = 0.2;
/** How often the main camera shows the world rather than one place from close by. */
const TO_THE_AIR = 0.86;
/** So many shots of single people at most, or one more, before the main camera shows a whole game again. Matthew wants to see everybody together far more often. Over the battle royale's island it stays three, because hardly anybody is in sight from up there. */
const BETWEEN_WIDE = 1;
/** How often a wide shot of a contest is one of those made for it. The others go past faces, or show its second place. */
const CONTEST_OWN = 0.7;
/** How many of the last flights not to repeat. */
const REMEMBERS = 10;
/** Then it makes way for the people who run. */
const DASH_TITLE_FOR = 2.8;
/** How many seconds ahead a new shot minds what drives past. Most are over by then, and the others are left when something does come. */
const LOOKS_AHEAD = 9;
/** Seconds that a train or a bus may stand in front of the camera. A car is gone by then. */
const COVERED_FOR = 0.35;
/** Metres to each side of somebody that matter to whoever films them. */
const NEAR = 72;
/** After the last blow, stay on it for a moment before going to the winner. */
const LAST_BLOW = 1.4;
/** The same after the finish of a game or a battle that was filmed as an ending: long enough to take in who it was, and to see them arrive. */
const TAKEN_IN = 2.3;
/** When it came to nothing, for instance because they slipped just below the top, this long to see what has become of them. */
const SEE_IT_THROUGH = 2;
/** Seconds that it takes at least to understand a new picture. Nobody cuts to an ending, or away from one, closer to the end than this. */
const A_LOOK = 1.2;
/** What it adds to somebody's story that this is about to happen to them. Less when it happens to people all the time. */
const DEED: Record<DeedKind, number> = { dies: 26, falls: 20, hurt: 10 }, COMMON = 4, LEAST = 0.4;
/** Cutting to something takes this long to understand, so what happens sooner than that is missed anyway. And after it, this long to see what became of them. */
const IN_TIME = 0.6, AFTERMATH = 1.8;
/** A story that will be over by the time anybody has understood the picture is worth this much less. */
const ALL_BUT_OVER = 16;
/** How much more somebody is worth who is chatting all the time: in an event, where the most exciting thing comes first, and when nothing else is on. */
const CHATTER = 26, CHATTER_IDLE = 40;
/** What a chatter in a game is worth who does nothing special. */
const CHATTER_BUSY = 34;
/** Between events, and while a chatter is around, whatever happens to somebody else is worth so much less. */
const NOT_A_CHATTER = 60;
/** From this on somebody counts as chatting. */
const IS_CHATTING = 0.3;
/** News of the town itself, whoever is in it. */
const TOWN_NEWS = new Set<Moment['kind']>(['winner', 'built', 'birth', 'revive', 'ship', 'explore']);
/** The cameras go to these before they happen, if they know of them, so many seconds ahead at most. The others only begin with what there is to see. */
const SEEN_COMING = new Set<Moment['kind']>(['catch', 'strike', 'dish', 'forge', 'level', 'skate', 'tame', 'deliver', 'sneak', 'rescue', 'argue', 'chat']), COMES_IN = 2.2;
/** Two people who will have a fight in a moment are in one picture if they are this close, in metres. */
const TOGETHER = 12;
/** A story with such a score doesn't have to wait until everybody has been in one picture again. */
const CANT_MISS = 84;
/** With so many left in a battle, it can be over any moment. */
const LAST_FEW = 3;
/** With no more than this many left, the main camera goes from one of them to the next, without a look at the whole battlefield in between. */
const FEW = 5;
/** The last seconds of a contest belong to whoever can still win it. */
const LAST_SECONDS = 12;
/** What a shot is about may go on for so much longer than the shot was meant to, if it is worth so much. */
const GOES_ON = 5, WORTH_STAYING = 70;
/** Another title may take the place of the one that is up after so many seconds. */
const TITLE_STAYS = 3.5;
/** A title doesn't cut off a shot that has only just begun. */
const JUST_BEGUN = 2;

class Operator {
  readonly camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, FARTHEST);
  readonly pose: Pose = { eye: new THREE.Vector3(0, 60, 120), at: new THREE.Vector3(), fov: 40, up: new THREE.Vector3(0, 1, 0) };
  shot: Shot | null = null;
  number = 0;
  age = 0;
  blocked = 0;
  /** The same for a train, a bus or anything else that has come in between. */
  covered = 0;
  /** Seconds that one of those it is about has been hidden behind another. */
  merged = 0;
  /** Seconds that the arms of the kraken have been in front of the camera. */
  armsFor = 0;
  tagged: number[] = [];
  tagTimer = 0;
  /** 0 to 1: how far the picture has moved up to make room for a large title along the bottom. */
  private room = 0;
  private elbows = new ElbowRoom();
  /** In the middle of a tree or a ruin. */
  stuck = false;
  /** Seconds that an ending has been without anybody in it who can still win. */
  astray = 0;

  begin(shot: Shot) {
    this.shot = shot;
    this.number++;
    this.age = this.blocked = this.covered = this.merged = this.armsFor = this.tagTimer = this.astray = 0;
    this.stuck = false;
  }

  move(dt: number, titled: boolean, bulky: readonly Bulk[]) {
    const fresh = this.age === 0;
    this.age += dt;
    this.room = Math.min(1, Math.max(0, this.room + (titled ? dt : -dt) / 0.6));
    this.pose.up!.set(0, 1, 0);
    this.shot!.rig.move(this.age, dt, this.pose);
    const { camera, pose } = this;
    const land = landAt(pose.eye.x, pose.eye.z);
    if (land || groundsAt(pose.eye.x, pose.eye.z)) this.stuck = !this.elbows.clear(pose.eye, pose.at, land ? growthOf(land.id)?.bulky ?? [] : bulky, fresh, dt);
    camera.position.copy(pose.eye);
    camera.fov = pose.fov;
    camera.up.copy(pose.up!);
    camera.lookAt(pose.at);
    camera.setViewOffset(1, 1, 0, TITLE_ROOM * this.room * this.room * (3 - 2 * this.room), 1, 1);
    camera.updateMatrixWorld();
  }
}

/** Seconds that one may hide the other before it cuts to another view of them. */
const MERGED_FOR = 0.8;
/** Hanging on something. */
const UP_IN_THE_AIR = new Set<Person['pose']>(['float', 'hoist', 'glide', 'balloon']);

export class Director {
  private ops = [new Operator(), new Operator()];
  private waiting: Waiting[] = [];
  private lastSeen: number[] = [];
  private now = 0;
  /** How many shots ago the main camera had a wide one, when that ended, and how long to wait for the next. */
  private sinceWide = 99;
  private wideAt = 0;
  private wideAfter = 0;
  /** The last few flights over the town, so they keep changing. */
  private flown: string[] = [];
  private vistas: Vistas;
  /** The last wide shot of a contest. */
  private contestShot = -1;
  private around: Surroundings;
  private scenery: Blocker[] = [];
  private trunks: readonly Bulk[] = [];
  private fieldAt = '';
  /** What is on it that a camera could end up inside of. */
  private bulky: readonly Bulk[] = [];
  private crates = '';
  /** Everything in the way of a camera, and which part of it `around` holds now. */
  private all: Blocker[];
  private near = '';
  /** What stands round whoever is filmed, without what drives past. */
  private standing: Blocker[];
  /** Everything that drives past while the next shot is being picked. Otherwise none. */
  private coming: Blocker[] = [];
  /** What only stands there during a battle. */
  private brought: Blocker[] = [];
  private traffic: Traffic;
  /** What is about to be decided, and when that was last so. */
  private ending: Ending | null = null;
  private endingAt = -99;
  /** How many were left in a battle, and since when. */
  private few = { left: 0, since: 0 };
  /** The battle whose last two have had their introduction, by when it began. */
  private finalOf = -1;
  /** The round of a cup that has had its wide shot. */
  private roundOf = 0;
  /** Titles that a game has already had on screen, and when that game began. */
  private told = { of: -1, titles: new Set<string>() };
  /** When each title of that game could first have been shown. */
  private heard = new Map<string, number>();
  /** What is about to happen to people, or only just has. Empty if nobody knows. */
  private deeds = new Map<number, Deed>();
  /** Is there somebody to film who is chatting? */
  private chatting = false;
  /** When something that the cameras knew of in advance is on screen. */
  private dueAt = new WeakMap<Moment, number>();
  private banner = new Banner();
  private shown: Title | null = null;
  /** The street fight on each camera, and how many shots of it there have been. */
  private following: ({ id: number; shown: number } | null)[] = [null, null];
  /** The same for a fight at sea, and when the last one was on the main camera. */
  private afloat: ({ id: number; shown: number } | null)[] = [null, null];
  private lastAfloat = -SEA_RESTS;
  private chart = () => ({ sea: this.status.sea, time: this.feed.time });
  private status: TownStatus;
  private trees: readonly TreePlan[];
  /** Where magic creatures live. */
  private homes: readonly Glade[];

  constructor(private feed: TownFeed, private blockers: Blocker[], private ground: Ground, opts: { sun: THREE.Vector3; lift: (id: number) => number; random?: () => number; trees?: readonly TreePlan[]; placements?: readonly Placement[]; landmarks?: readonly Landmark[]; glades?: readonly Glade[]; /** What drives in the streets, now and in the next seconds. */ streets?: Traffic['streets'] }) {
    this.trees = opts.trees ?? [];
    this.all = this.standing = blockers;
    this.traffic = { trip: null, battle: false, streets: opts.streets ?? (() => []) };
    const palms = (opts.placements ?? []).filter((p) => p.model === 'tree_palm').map(({ x, y, z, scale: k }) => ({ x0: x - 1.8 * k, x1: x + 1.8 * k, z0: z - 1.8 * k, z1: z + 1.8 * k, from: y + 2.2 * k, h: y + 4.5 * k }));
    this.around = { people: feed.people, blockers, palms, ground, sun: opts.sun, lift: opts.lift, time: () => feed.time, random: opts.random ?? Math.random, game: () => this.status.game };
    this.status = feed.status();
    this.homes = opts.glades ?? [];
    this.vistas = new Vistas(blockers, opts.glades, opts.landmarks);
  }

  get mainCamera() { return this.ops[MAIN].camera; }
  get altCamera() { return this.ops[ALT].camera; }

  update(dt: number, moments: Moment[], status: TownStatus) {
    this.now += dt;
    this.status = status;
    // The ground there is known from its number.
    if (status.sea.explore.land) continentOf(status.sea.explore.land.id);
    this.mindTheCrates();
    Object.assign(this.traffic, { trip: status.trip, battle: status.wilds.isle });
    const passers = passing(this.feed.time, 0, this.traffic);
    this.hearNews();
    this.lookAhead();
    for (const moment of moments) if (!this.dueAt.has(moment)) this.waiting.push({ moment, since: this.now });
    this.waiting = this.waiting.filter((w) => this.now - w.since < (isNewLand(w.moment) ? LAND_WAITS : FRESH[w.moment.kind]));
    this.ending = this.findEnding();
    if (this.ending) this.endingAt = this.now;
    for (const which of [MAIN, ALT]) {
      const op = this.ops[which];
      if (op.shot?.about) op.shot.subjects = op.shot.about();
      if (this.isOver(op, which)) this.cut(op, which);
      if (which === MAIN) this.shown = this.banner.next(this.wantedTitle(), this.now);
      op.move(dt, which === MAIN && this.title() !== null, this.bulky);
      this.watchTheView(op, dt, passers);
      for (const id of op.shot!.subjects) this.lastSeen[id] = this.now;
    }
  }

  /** What the town has told that isn't on screen yet, if the picture runs behind it. */
  private lookAhead() {
    const { ahead, people } = this.feed;
    this.chatting = !this.covering && people.some((p) => p.chat && p.visible && this.lively(p.id) >= IS_CHATTING);
    this.deeds.clear();
    if (!ahead) return;
    // The first thing that is still to come counts, or else the last thing that happened.
    for (const d of ahead.deeds) if (people[d.id] && (this.deeds.get(d.id)?.in ?? -1) < 0) this.deeds.set(d.id, d);
    for (const { moment, in: seconds } of ahead.moments) {
      if (seconds > COMES_IN || !SEEN_COMING.has(moment.kind) || this.dueAt.has(moment) || !moment.subjects.every((id) => people[id])) continue;
      this.dueAt.set(moment, this.now + seconds);
      this.waiting.push({ moment, since: this.now + seconds });
    }
  }

  /** 0 to 1: how much somebody chats. */
  private lively(id: number) { return liveliness(this.feed.people[id].chat, this.feed.time); }

  /** What it adds to a story that something is about to happen to somebody in it. */
  private tension(ids: readonly number[]): number {
    const common = Math.max(LEAST, Math.min(1, COMMON / Math.max(1, this.deeds.size)));
    return Math.max(0, ...ids.map((id) => { const d = this.deeds.get(id); return d && d.in > IN_TIME ? DEED[d.kind] * common : 0; }));
  }

  /** Is something about to happen to somebody in this shot, or has it only just? */
  private isAboutTo({ shot }: Operator): boolean { return shot!.subjects.some((id) => (this.deeds.get(id)?.in ?? -99) > -AFTERMATH); }

  /** The same game or battle as it will be on screen in a few seconds. */
  private get gameAhead() {
    const next = this.feed.ahead?.status, { event } = this.status;
    return next?.game?.stage === 'playing' && next.game.id === this.status.game?.id && next.event?.startsAt === event?.startsAt ? next.game : null;
  }
  private get fightAhead() {
    const next = this.feed.ahead?.status?.battle;
    return next?.phase === 'fight' && next.phaseAt === this.status.battle?.phaseAt ? next : null;
  }

  /** All that is going on, with what is about to begin. Each with what it is worth apart from who it is about and when they were last seen. */
  private stories<S extends { kind: string; subjects: number[]; score: number }>(now: readonly S[], next: readonly S[] | undefined): { s: S; worth: number }[] {
    const same = (a: S, b: S) => a.kind === b.kind && a.subjects[0] === b.subjects[0];
    const coming = next?.filter((s) => s.subjects.every((id) => this.feed.people[id]?.visible) && !now.some((o) => same(s, o))) ?? [];
    return [
      ...now.map((s) => ({ s, worth: s.score + this.tension(s.subjects) - (next && !next.some((o) => same(s, o)) && !this.tension(s.subjects) ? ALL_BUT_OVER : 0) })),
      ...coming.map((s) => ({ s, worth: s.score + this.tension(s.subjects) })),
    ];
  }

  /** What somebody in the picture brings with them: that they chat, and that they haven't been seen for a while. */
  private turn(ids: readonly number[]): number { return Math.max(...ids.map((id) => 8 * this.unseen(id) + CHATTER * this.lively(id))); }

  /** Where the battle is that goes on. */
  private get grounds(): Grounds { return this.status.battle ? venueOf(this.status.battle.venue).grounds : ISLAND; }

  /** Hills and trees to keep the cameras out of: only those round the field of this battle, because the island has thousands. */
  private visit(field: Circle | null) {
    const near = (x: number, z: number) => !!field && Math.hypot(x - field.x, z - field.z) < field.r + 70;
    this.scenery = this.grounds.blockers.filter((b) => near((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2));
    this.trunks = this.grounds.bulky.filter((b) => near(b.x, b.z));
    this.crates = '-';
  }

  /** Weapon racks and crates come and go during a battle, and the cameras must not end up behind one. */
  private mindTheCrates() {
    const { battle } = this.status;
    const field = battle && battle.phase !== 'entries' ? battle.field : null, at = field ? `${field.x} ${field.z} ${field.r}` : '';
    if (at !== this.fieldAt) {
      this.fieldAt = at;
      this.visit(field);
    }
    const big = battle?.supplies.filter((s) => s.kind !== 'pile') ?? [];
    const key = big.map((s) => s.id).join();
    if (key === this.crates) return;
    this.crates = key;
    this.near = '';
    this.bulky = [...this.trunks, ...big.map(({ kind, x, z }) => ({ x, z, r: kind === 'armoury' ? 2.4 : 1.15, top: groundHeight(x, z) + (kind === 'crate' ? 1.5 : kind === 'armoury' ? 4.3 : 2.1), low: kind === 'crate' }))];
    const racks = big.map(({ kind, x, z }) => {
      const wide = kind === 'armoury' ? 1.4 : 0.8, h = kind === 'crate' ? MODELS.crate_epic.h : kind === 'armoury' ? 4.1 : MODELS.weapon_rack.h;
      // Smaller than they are, or everyone reaching into one would count as hidden.
      return { x0: x - wide, x1: x + wide, z0: z - wide, z1: z + wide, h: groundHeight(x, z) + h };
    });
    this.brought = racks;
    this.all = this.scenery.length + racks.length ? [...this.blockers, ...this.scenery, ...racks] : this.blockers;
    this.lookNear(undefined);
  }

  /** Among the many thousands of things in the world, only those near the subject are worth asking about. Without one all of them count. */
  private lookNear(at: { x: number; z: number } | undefined) {
    const cell = 12, key = at ? `${Math.floor(at.x / cell)} ${Math.floor(at.z / cell)}` : '';
    if (key === this.near) return;
    this.near = key;
    this.standing = at ? this.standingNear(at) : this.all;
    this.around.blockers = this.coming.length ? [...this.standing, ...this.coming] : this.standing;
  }

  private standingNear(at: { x: number; z: number }): Blocker[] {
    const near = (b: Blocker) => b.x1 > at.x - NEAR && b.x0 < at.x + NEAR && b.z1 > at.z - NEAR && b.z0 < at.z + NEAR;
    // On a new continent nothing is in the way but what grows there.
    const land = landAt(at.x, at.z), growth = land && growthOf(land.id);
    if (growth) return growth.bulky.map(({ x, z, r, top }) => ({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, h: top })).filter(near);
    // The land where battles are fought has things on it that the town doesn't know of, also when there is no battle.
    const grounds = groundsAt(at.x, at.z), there = [...(grounds ? nearbyOf(grounds.blockers).at(at.x, at.z) : []), ...this.brought.filter(near)];
    const here = nearbyOf(this.blockers).at(at.x, at.z);
    return there.length ? [...here, ...there] : here;
  }

  /** While `pick` picks a shot, whatever will drive past in the meantime counts as if it were there. */
  private mindingTraffic(pick: () => Shot): Shot {
    this.coming = passing(this.feed.time, LOOKS_AHEAD, this.traffic);
    this.near = '-';
    this.lookNear(undefined);
    const shot = pick();
    this.coming = [];
    this.near = '-';
    this.lookNear(undefined);
    return shot;
  }

  // --- When to cut --------------------------------------------------------

  private isOver(op: Operator, which: number): boolean {
    const { shot, age } = op;
    const watch = which === MAIN ? this.watched : null;
    if (!shot || shot.watch !== (watch ?? undefined)) return true;
    if (watch) return age >= shot.seconds || (age > 2 && op.blocked > 1.2);
    const opening = which === MAIN ? this.opening : null;
    if (!shot || shot.opening !== (opening ?? undefined)) return true;
    if (opening) return false;
    const ending = which === MAIN ? this.endingOver(op) : null;
    if (ending !== null) return ending;
    // A train has pulled in, or a bus has stopped right in front of the camera.
    if (op.covered > COVERED_FOR && age > 1) return true;
    if (shot.kind === 'pool' && !isInPool(this.feed.people[shot.subjects[0]])) return true;
    if ((shot.brawl ?? shot.sea) !== undefined && age > SHORTEST && this.newLand(which)) return true;
    if (shot.brawl !== undefined) return this.brawlMovedOn(op, which);
    if (shot.sea !== undefined) return this.seaMovedOn(op, which);
    // Two of them look like one.
    if (op.merged > MERGED_FOR && age > SHORTEST - 1) return true;
    // The main camera has just taken over whoever this one was on.
    if (which === ALT && shot.subjects.some((id) => this.busyElsewhere(which).includes(id))) return true;
    // The winner of a battle keeps the camera for as long as they are on the island.
    // Somebody has just won. Nothing may cut away in that very moment, and after it comes the winner.
    if (which === MAIN && shot.kind !== 'winner' && shot.subjects.length && this.now - (this.waiting.find((w) => w.moment.kind === 'winner')?.since ?? -99) < LAST_BLOW && (this.status.game || this.status.battle)) return false;
    const holds = age < shot.seconds + GOES_ON && age > SHORTEST - 1 && this.isAboutTo(op);
    if (age >= shot.seconds && !holds && !(which === MAIN && shot.kind === 'winner' && (this.status.battle?.phase === 'won' || this.status.game?.stage === 'won')) && !(age < shot.seconds + GOES_ON && which === MAIN && this.goesOn(shot))) return true;
    if (shot.subjects.some((id) => !this.feed.people[id].visible || ON_BOARD.has(this.feed.people[id].place))) return true;
    // Somebody left the event, or joined it.
    if (shot.kind !== 'winner' && shot.subjects.some((id) => !this.mayFilm(which, this.feed.people[id]))) return true;
    // Back on their feet.
    if (shot.kind.startsWith('ride-') && shot.subjects.some((id) => !this.feed.people[id].seat)) return true;
    if (this.fight && this.fightMovedOn(op, which)) return true;
    if (shot.kind === 'timber' || shot.kind === 'built') return false;
    if (age > 1.5 && this.fallsOn(op)) return true;
    if (this.play && this.playMovedOn(op, which)) return true;
    // Two people who were together went their own ways, and the picture is of the empty spot between them.
    if (!this.fight && !this.play && shot.subjects.length === 2 && age > 2) {
      const [a, b] = shot.subjects.map((id) => this.feed.people[id]);
      if (Math.hypot(a.x - b.x, a.z - b.z) > 3.2) return true;
    }
    if (op.stuck && age > 1 && !this.title()) return true;
    // A winner close against a rock counts as hidden from every side, and still keeps the camera.
    if (op.blocked > 1.2 && age > 2 && !this.title() && shot.kind !== 'winner') return true;
    // The main camera has turned to the same person, for their medal.
    if (which === ALT && this.ops[MAIN].shot?.kind === 'loot' && shot.subjects.some((id) => this.busyElsewhere(ALT).includes(id))) return true;
    if (which !== MAIN) return false;
    // Turn to an event as soon as its opening is over, whatever was on.
    if (this.covering && shot.wide && !this.isVenue(shot.place())) return true;
    const urgent = this.bestMoment(which);
    if (urgent?.moment.kind === 'winner' && shot.kind !== 'winner') return !(this.status.battle || this.status.game) || this.now - urgent.since > LAST_BLOW;
    if (shot.kind === 'brewing' && this.brawlToFilm(which)) return true;
    if (age < SHORTEST) return false;
    if (this.brewing && shot.kind !== 'brewing' && shot.weight < 90) return true;
    if (this.newLand(which) && shot.kind !== 'birth' && shot.kind !== 'winner' && shot.kind !== 'loot') return true;
    // The world gets to be looked at.
    if (shot.wide && !this.covering && age < TAKE_IT_IN && !(urgent && (CANT_WAIT.has(urgent.moment.kind) || urgent.moment.medal))) return false;
    // A newborn, a winner and a find get to finish.
    if (shot.kind !== 'birth' && shot.kind !== 'winner' && shot.kind !== 'loot' && shot.kind !== 'ship-land-ho' && (this.seaFight(which) || this.brawlToFilm(which))) return true;
    return !!urgent && this.scoreOf(urgent.moment) >= INTERRUPTS && this.scoreOf(urgent.moment) > shot.weight;
  }

  // --- How it ends --------------------------------------------------------

  /**
   * Whoever can still win, as soon as it is about to be decided. Until then the main camera goes round and shows a bit of everything.
   * From then on it shows only them, and nothing pulls it away until everybody has seen how it ends.
   */
  private findEnding(): Ending | null {
    const { people } = this.feed, { battle, event, live, liveLeaders } = this.status;
    const open = (ids: number[]) => ids.filter((id) => people[id].visible && people[id].inEvent);
    if (this.play) {
      const { climax } = this.play, ids = climax ? open(climax.ids) : [], next = this.gameAhead?.climax, winner = this.winnerAhead;
      // Who it will be is known by now, so that is the one to be with.
      if (winner && open([winner.id]).length) return { ids: [winner.id, ...ids.filter((id) => id !== winner.id)], within: winner.in };
      if (ids.length) return { ids, within: climax!.within };
      const soon = next ? open(next.ids) : [];
      return soon.length ? { ids: soon, within: next!.within + this.feed.ahead!.lead } : null;
    }
    if (this.fight) {
      const { left } = this.fight;
      if (left !== this.few.left) this.few = { left, since: this.now };
      // A cup ends with a final, in a ring of its own.
      if (battle!.cup || left < 2 || left > LAST_FEW + 1 || (left > LAST_FEW && !this.winnerAhead && (this.fightAhead?.left ?? left) > LAST_FEW)) return null;
      const ids = people.filter((p) => p.inEvent && p.visible && p.health !== null && p.pose !== 'down').sort((a, b) => b.health! - a.health!).map((p) => p.id);
      const winner = this.winnerAhead?.id;
      if (winner !== undefined && ids.includes(winner)) ids.splice(0, ids.length, winner, ...ids.filter((id) => id !== winner));
      return ids.length > 1 ? { ids, within: 1 } : null;
    }
    if (battle || this.status.game || !this.covering || !live || !event || live.endsIn <= 0 || live.endsIn > LAST_SECONDS) return null;
    const ids = open(liveLeaders.slice(0, 2));
    return ids.length ? { ids, within: live.endsIn } : null;
  }

  /** Whoever will have won in a few seconds. */
  private get winnerAhead(): { id: number; in: number } | null {
    const next = this.feed.ahead?.moments.find(({ moment: m }) => m.kind === 'winner' && m.subjects.length);
    return next ? { id: next.moment.subjects[0], in: next.in } : null;
  }

  /** Null if it is for the usual rules to say. */
  private endingOver(op: Operator): boolean | null {
    const { ending } = this, { age } = op, shot = op.shot!, seen = (id: number) => shot.subjects.includes(id);
    if (!ending) {
      if (!shot.ending) return null;
      const over = !this.play && !this.fight, since = this.now - this.endingAt;
      return since < (over ? TAKEN_IN : SEE_IT_THROUGH) ? false : !over || null;
    }
    const leader = this.feed.people[ending.ids[0]];
    if (!shot.ending) {
      // Somebody has won already, and others are still on their way.
      if (shot.kind === 'winner') return null;
      // So late that a cut would lose it, if it is to be seen from here.
      if (ending.within < A_LOOK && ending.within > 0 && age < SHORTEST && !shot.wide && seen(leader.id) && op.blocked < 0.3) return false;
      return age > (seen(leader.id) ? 2.5 : 1);
    }
    // The third of them is out, and the last two get their introduction.
    if (this.fight?.left === 2 && this.finalOf !== this.fight.phaseAt && this.now - this.few.since > LAST_BLOW) return true;
    // Whoever leads a contest can leave it at any time.
    if (!this.play && !this.fight && shot.subjects.some((id) => !this.mayFilm(MAIN, this.feed.people[id]))) return true;
    if (op.covered > COVERED_FOR && age > (shot.about ? A_LOOK * 2 : 1)) return true;
    if (op.blocked > (shot.about ? 3 : 1.2) && age > 2) return true;
    if (op.stuck && age > 1) return true;
    if (op.astray > SEE_IT_THROUGH) return true;
    // Somebody else is about to win, or to lose.
    if (ending.within < 1.5 && !shot.about && !seen(leader.id) && age > 2) return true;
    this.announce(op, ending.ids);
    return age > shot.seconds && ending.within > A_LOOK * 2;
  }

  /** A title that comes up about somebody who is in the picture already goes over that, instead of cutting to somewhere else. */
  private announce(op: Operator, about: readonly number[]) {
    const shot = op.shot!;
    if (!this.play || (shot.title && op.age - (shot.titleAt ?? 0) < TITLE_STAYS)) return;
    const { news } = this;
    if (!news || !news.subjects.some((id) => about.includes(id))) return;
    this.told.titles.add(news.title!.text);
    shot.title = news.title;
    shot.titleFor = readingTime(news.title!);
    shot.titleAt = op.age;
  }

  private endingShot(op: Operator): Shot | null {
    const { people } = this.feed, { ending, camera, play } = this, { ids } = ending!;
    const mine = (s: { subjects: number[] }) => s.subjects.some((id) => ids.includes(id));
    this.lookNear(people[ids[0]]);
    if (this.fight) {
      const last = this.lastTwo();
      if (last) return { ...last, ending: true };
    }
    if (play && camera) {
      const own = camera.climax?.(ending!, play, this.around), now = () => this.status.game;
      const shot = own ? this.endingOf(own.rig, () => own.place, () => (now() ? own.caption(now()!) : ''), () => this.ending?.ids ?? ids, own.title && (() => (now() ? own.title!(now()!) : null))) : camera.apart ? null : this.together(ids);
      if (shot) return shot;
      const spot = play.spots.filter(mine).sort((a, b) => b.score + (b.subjects.includes(ids[0]) ? 20 : 0) - a.score - (a.subjects.includes(ids[0]) ? 20 : 0));
      for (const s of spot.slice(0, 4)) { const shot = this.spotShot(op, MAIN, s); if (shot) return { ...shot, ending: true }; }
    }
    const { live } = this.status, { contest } = this;
    if (!play && !this.fight && live) {
      // A contest: the one in front, and their last chance to be overtaken.
      const [first, second] = live.scores, left = Math.ceil(live.endsIn);
      const shot = this.personShot(op, [ids[0]], () => (this.status.live?.scores[0] ? `${this.status.live.scores[0].name} leads with ${this.status.live.scores[0].score}` : sentence(people[ids[0]])), 95);
      if (shot && first) return { ...shot, seconds: LAST_SECONDS + 4, ending: true, kind: contest ? shot.kind : 'ending', title: { text: `The last ${left} seconds`, note: second ? `${first.name} ${first.score}, ${second.name} ${second.score}` : `${first.name} leads with ${first.score}` } };
      return shot && { ...shot, ending: true };
    }
    const shot = this.together(ids);
    if (shot) return shot;
    if (this.fight) for (const s of this.fight.spots.filter(mine)) { const shot = this.pairShot(s); if (shot) return { ...shot, story: s.kind, ending: true }; }
    const alone = this.personShot(op, [ids[0]], () => sentence(people[ids[0]]), 90);
    return alone && { ...alone, ending: true };
  }

  /** All of them in one picture, as long as they are close enough to each other for that. */
  private together(ids: number[]): Shot | null {
    const { people } = this.feed, rig = everyone(this.around, () => this.ending?.ids ?? [], { lowest: this.camera?.lowest });
    if (!rig) return null;
    const first = people[ids[0]];
    const caption = () => {
      const now = this.ending?.ids ?? [], left = this.play?.left ?? this.fight?.left ?? 0;
      const out = rig.shows().find((id) => !now.includes(id));
      if (this.play && out !== undefined && !this.status.game?.spots.some((s) => s.title && s.subjects.some((id) => now.includes(id)))) return `${people[out].name} is out. ${left > 1 ? `Only ${left} are left` : 'That leaves one'}`;
      if (this.fight) return out !== undefined ? this.fightCaption([out, ...now], this.stillIn()) : this.stillIn();
      const news = this.play?.spots.find((s) => s.subjects.some((id) => now.includes(id) || id === out));
      return news?.caption ?? (left > 1 ? `Only ${left} are left` : sentence(people[now[0] ?? ids[0]]));
    };
    return this.endingOf(rig, () => first.place, caption, rig.shows);
  }

  private endingOf(rig: Rig, place: () => string, caption: () => string, about: () => number[], titled?: Shot['titled']): Shot {
    return { kind: 'ending', subjects: about(), about, rig, seconds: 14, weight: 97, wide: false, tagRange: 30, place, caption, titled, ending: true };
  }

  /** Is what this shot is about still going on, so that a cut would leave in the middle of it? */
  private goesOn(shot: Shot): boolean {
    const spots = this.play?.spots ?? this.fight?.spots;
    return !shot.wide && !!spots?.some((s) => s.kind === shot.story && s.subjects[0] === shot.subjects[0] && s.score >= WORTH_STAYING);
  }

  /** How much of somebody in this shot is behind somebody else in it, or behind the creature that they are with. */
  private mostHidden({ shot, pose }: Operator): number {
    const people = shot!.subjects.map((id) => this.feed.people[id]), [p] = people;
    if (people.length > 1 || !isTaming(p)) return mostHidden(pose.eye, people);
    const creature = creatureWith(p, this.status.wilds.herd, this.feed.time);
    return creature ? hiddenPart(pose.eye, figureOf(p), creature) : 0;
  }

  private watchTheView(op: Operator, dt: number, passers: Blocker[]) {
    const { shot, pose } = op;
    op.astray = shot!.ending && this.ending && !shot!.subjects.some((id) => this.ending!.ids.includes(id)) ? op.astray + dt : 0;
    if (shot!.sea !== undefined) op.armsFor = armsInFront(this.chart, pose) > ARMS_COVER ? op.armsFor + dt : 0;
    if (!shot!.subjects.length) return;
    op.merged = this.mostHidden(op) > TOO_MUCH ? op.merged + dt : 0;
    this.lookNear(this.feed.people[shot!.subjects[0]]);
    // Of several who may win, one behind a post now and then is no reason to go.
    const sees = shot!.about ? shot!.subjects.filter((id) => seesAll(this.around, pose.eye, [id])).length >= shot!.subjects.length * 0.65 && seesAll(this.around, pose.eye, [this.ending?.ids[0] ?? shot!.subjects[0]]) : seesAll(this.around, pose.eye, shot!.subjects);
    op.blocked = sees ? 0 : op.blocked + dt;
    op.covered = openAir(passers, pose.eye, 0.2) && seesAll({ ...this.around, blockers: passers }, pose.eye, shot!.subjects, false) ? 0 : op.covered + dt;
  }

  // --- What to show -------------------------------------------------------

  private cut(op: Operator, which: number) {
    const before = op.shot;
    const { random } = this.around;
    if (which === MAIN && before?.wide) {
      this.wideAt = this.now;
      this.wideAfter = WIDE_AFTER[0] + random() * (WIDE_AFTER[1] - WIDE_AFTER[0]);
    }
    const shot = this.mindingTraffic(() => this.choose(op, which));
    const to = this.feed.people[shot.subjects[0]];
    // From high above the town, fly down to the next subject instead of cutting. Not all the way to the mountains, through the hills.
    const near = to && Math.hypot(to.x - op.pose.eye.x, to.z - op.pose.eye.z) < FLY_WITHIN;
    if (which === MAIN && before?.kind.startsWith('aerial') && op.pose.eye.y > 30 && near && shot.kind !== 'loot' && op.age > 1) {
      const flight = 3.2 + random() * 0.8, { place, caption } = shot;
      shot.rig = flyInto(op.pose, shot.rig, flight);
      shot.seconds = Math.max(shot.seconds, 10);
      // Until they can be seen, their name would seem to belong to somebody the camera passes on the way.
      const isThere = () => op.age > flight * 0.85;
      shot.place = () => (isThere() ? place() : before.place());
      shot.caption = () => (isThere() ? caption() : '');
    }
    op.begin(shot);
    if (which === MAIN) this.sinceWide = shot.wide ? 0 : this.sinceWide + 1;
  }

  /** The part of an event's opening that should be on the main camera now. */
  private get opening(): string | null {
    const { event, battle, game } = this.status;
    if (!event) return null;
    if (game) {
      if (game.stage !== 'gathering') return this.camera?.opening(game, this.feed.time) ?? null;
      const left = event.startsAt - this.feed.time;
      return this.feed.time - game.partAt < CALL ? 'game-call' : left <= COUNTDOWN ? 'game-countdown' : busPart(this.status.trip, event.startsAt, this.feed.time);
    }
    const startsIn = event.startsAt - this.feed.time;
    return battle ? arenaPart(battle, startsIn, this.feed.time) : openingPart(startsIn);
  }

  /** Is an event under way, so that the main camera belongs to it? */
  private get covering() {
    const { event } = this.status;
    return event !== null && event.startsAt <= this.feed.time;
  }

  /** The battle, while people are fighting it. */
  private get fight() {
    const { battle } = this.status;
    return battle?.phase === 'fight' ? battle : null;
  }

  /** The game that is on, while somebody can still win it. */
  private get play() {
    const { game } = this.status;
    return game?.stage === 'playing' ? game : null;
  }

  /** How the contest that is on wants to be filmed. */
  private get contest() {
    const { event, game, battle } = this.status;
    return this.covering && !game && !battle ? CONTEST_CAMERAS[event!.places[0]] : undefined;
  }

  private get camera() { return this.status.game && GAME_CAMERAS[this.status.game.id]; }

  private isVenue(place: string) { return this.status.game ? true : this.status.battle ? place === this.grounds.name : !!this.status.event?.places.some((id) => PLACE_NAMES[id] === place); }

  /** While an event is on, the main camera films only the people in it, and the other camera everyone else. */
  private mayFilm(which: number, p: Person) {
    // On the train they are for the train's own shots, which move along with it.
    if (!p.visible || ON_BOARD.has(p.place)) return false;
    // The second camera may find another fight, but nobody on their way home from one.
    if ((this.status.battle || this.play) && which === ALT) return p.inEvent || !UP_IN_THE_AIR.has(p.pose);
    return !this.covering || p.inEvent === (which === MAIN);
  }

  /** What the admin page wants to see, as long as there is anything to see of it. */
  private get watched(): string | null {
    const { watch } = this.status;
    if (!watch) return null;
    if ('place' in watch) return watch.place;
    const p = this.feed.people[watch.person];
    return p?.visible && !ON_BOARD.has(p.place) ? `${watch.person}` : null;
  }

  private watchShot(op: Operator): Shot {
    const watch = this.status.watch!;
    if ('place' in watch) return this.placeShot(watch.place, false);
    const p = this.feed.people[watch.person];
    // With no clear view of them, look from above until there is one.
    return this.personShot(op, [p.id], () => sentence(p), 100) ?? { ...this.aerialShot(), seconds: 4 };
  }

  private choose(op: Operator, which: number): Shot {
    const { random } = this.around;
    const watch = which === MAIN && this.watched;
    if (watch) return { ...this.watchShot(op), watch };
    if (which === MAIN && this.opening) return this.openingShot(this.opening);
    if (which === MAIN && this.ending) {
      const shot = this.endingShot(op);
      if (shot) return shot;
    }
    if (this.fight && (which === MAIN || random() < 0.7)) {
      const shot = this.fightShot(op, which);
      if (shot) return shot;
    }
    if (this.play && (which === MAIN || random() < 0.7)) {
      const shot = this.playShot(op, which);
      if (shot) return shot;
    }
    const next = this.bestMoment(which)?.moment, winner = next?.kind === 'winner' || next?.kind === 'built';
    const land = winner ? undefined : this.newLand(which);
    if (land) {
      this.waiting.splice(this.waiting.indexOf(land), 1);
      const shot = this.momentShot(op, land.moment);
      if (shot) return shot;
    }
    // A fight at sea takes long enough to join it after somebody's medal.
    const sea = winner || (next?.medal && !this.afloat[which]) ? null : this.seaFight(which);
    if (sea) return this.seaShot(which, sea);
    this.afloat[which] = null;
    const brawl = winner ? null : this.brawlToFilm(which);
    if (brawl) return this.brawlShot(which, brawl);
    const row = which === MAIN && !winner && this.brewing && this.brewingShot(op, this.brewing);
    if (row) return row;
    this.following[which] = null;
    const falling = this.fallsOn(op);
    if (falling) {
      this.waiting.splice(this.waiting.indexOf(falling), 1);
      const shot = this.momentShot(op, falling.moment);
      if (shot) return shot;
    }
    const best = this.bestMoment(which);
    const person = this.bestPerson(which);
    const momentWorth = best ? this.worth(best.moment) + 14 : -1;
    const urgent = best && this.scoreOf(best.moment) >= INTERRUPTS;

    const waited = this.now - this.wideAt;
    const wideDue = which === ALT ? random() < 0.4 : this.covering ? this.sinceWide >= 2 + Math.floor(random() * 2) : waited > this.wideAfter;
    // After a while the world comes before all but the rarest moments, and it always comes before those of residents.
    const canWait = !(best && (CANT_WAIT.has(best.moment.kind) || best.moment.medal));
    const overdue = which === MAIN && !this.covering && canWait && (waited > WIDE_OVERDUE || !best?.moment.subjects.some((id) => this.feed.people[id].chat));
    if (wideDue && (!urgent || overdue)) {
      const wide = this.wideShot(op, which);
      if (wide) return wide;
    }
    if (best && momentWorth >= (person?.worth ?? 0)) {
      this.waiting.splice(this.waiting.indexOf(best), 1);
      const shot = this.momentShot(op, best.moment);
      if (shot) return shot;
    }
    if (person) {
      const p = this.feed.people[person.id];
      const shot = this.personShot(op, [p.id], () => sentence(p), 30);
      if (shot) return shot;
      // No clear view of them right now: try someone else next time.
      this.lastSeen[p.id] = this.now - UNSEEN_MATTERS / 2;
    }
    return this.wideShot(op, which) ?? this.aerialShot();
  }

  private openingShot(part: string): Shot {
    const { name, places } = this.status.event!;
    const { battle } = this.status;
    if (this.status.game) return this.gameOpening(part);
    if (battle) {
      const star = part === 'arena-taken' || part === 'arena-landing' ? this.feed.people[battle.star!] : null;
      const there = battle.phase === 'drop' || part === 'arena-call';
      const coming = part === 'arena-ship';
      if (star) this.lookNear(battle.mark ?? star);
      return {
        kind: part, subjects: star ? [star.id] : [], seconds: 99, weight: 100, wide: !star, tagRange: there ? 90 : 60, opening: part,
        rig: arenaRig(part as ArenaPart, this.around, battle, () => airshipAt(this.status.airship, this.feed.time)),
        place: () => (there ? this.grounds.name : 'The town'), caption: () => (star ? sentence(star) : coming ? 'The airship is on its way' : name),
      };
    }
    return {
      kind: `opening-${part}`, subjects: [], seconds: 99, weight: 100, wide: true, tagRange: 40, opening: part,
      rig: openingRig(places[0], part as OpeningPart), place: () => PLACE_NAMES[places[0]], caption: () => name,
    };
  }

  /** The large title over the main camera. */
  title(): Title | null { return this.shown; }

  /** The one that suits the picture at this moment. */
  private wantedTitle(): Title | null {
    const { event, battle } = this.status;
    const { opening } = this;
    if (event && this.status.game && opening) return this.ops[MAIN].shot?.titled?.() ?? null;
    if (event && battle && opening) return arenaTitle(opening as ArenaPart, battle, event.startsAt - this.feed.time);
    if (event && opening) {
      const left = Math.ceil(event.startsAt - this.feed.time);
      return { text: event.name, note: left > 0 ? `Starts in ${left}` : `Type ${event.command} to join in` };
    }
    const { shot, age } = this.ops[MAIN], own = shot?.ending && shot.titled?.();
    if (own) return own;
    return (shot?.title && age - (shot.titleAt ?? 0) < (shot.titleFor ?? (shot.ending ? ENDING_TITLE_FOR : shot.kind === 'loot' ? SHOW_TITLE_FOR : shot.kind === 'arena-dash' || shot.kind === 'cup-round' ? DASH_TITLE_FOR : TITLE_FOR)) && shot.title) || null;
  }

  private busyElsewhere(which: number): number[] { return this.ops[1 - which].shot?.subjects ?? []; }

  /** During an event the best story belongs on the main camera, also when the other one found it first. That one cuts to somebody else then. */
  private takenFrom(which: number): number[] { return which === MAIN ? [] : this.busyElsewhere(which); }

  private unseen(id: number) { return Math.min(UNSEEN_MATTERS, this.now - (this.lastSeen[id] ?? -UNSEEN_MATTERS)) / UNSEEN_MATTERS; }

  /** Whoever won comes before everything else, such as a ship in trouble in that same second. And they have only just been seen, which must not cost them the picture of their prize. */
  private worth(m: Moment) { return m.kind === 'winner' ? 1000 : this.scoreOf(m) + 20 * (m.medal ? 1 : Math.max(0, ...m.subjects.map((id) => this.unseen(id)))) + CHATTER * Math.max(0, ...m.subjects.map((id) => this.lively(id))); }

  /** While somebody is around who chats, they come before residents and players who have left, whatever those are up to. */
  private scoreOf(m: Moment) { return m.score - (this.chatting && !m.medal && !TOWN_NEWS.has(m.kind) && !m.subjects.some((id) => this.lively(id) >= IS_CHATTING) ? NOT_A_CHATTER : 0); }

  private bestMoment(which: number): Waiting | null {
    const taken = this.busyElsewhere(which);
    let best: Waiting | null = null;
    for (const w of this.waiting) {
      const { subjects, kind, medal } = w.moment;
      // Winners belong on the main camera, even though the event is over by the time they are named. So do the other medals.
      // Neither waits for the other camera to be done with the same person, or the winner would still be on when their prize comes.
      const first = kind === 'winner' || medal;
      if ((first || kind === 'built' || (isNewLand(w.moment) && !this.covering)) && which === ALT) continue;
      // How a fight at sea ends goes over the picture of it on the main camera.
      if (kind === 'ship' && which === ALT && this.seaBattle?.ship === w.moment.ship!.id) continue;
      if (subjects.some((id) => (taken.includes(id) && !first) || !(kind === 'winner' || this.mayFilm(which, this.feed.people[id])))) continue;
      if (!best || this.worth(w.moment) > this.worth(best.moment)) best = w;
    }
    return best;
  }

  /** Whoever most deserves a turn: those who chat, then other players who are around, then everybody else. Among those, whoever has waited longest. */
  private bestPerson(which: number): { id: number; worth: number } | null {
    const taken = this.busyElsewhere(which);
    const { random } = this.around;
    let best: { id: number; worth: number } | null = null;
    for (const p of this.feed.people) {
      if (taken.includes(p.id) || !this.mayFilm(which, p)) continue;
      const rank = this.status.liveLeaders.indexOf(p.id);
      const again = this.ops[which].shot?.subjects.includes(p.id) ? -20 : 0;
      const worth = 10 + again + (p.chat ? 34 : 18) * this.unseen(p.id) + CHATTER_IDLE * this.lively(p.id) + (rank >= 0 ? 16 - rank * 2 : 0) + (p.pose === 'stand' || p.pose === 'sit' ? -8 : p.pose === 'sleep' ? -24 : 0) + random() * 9;
      if (!best || worth > best.worth) best = { id: p.id, worth };
    }
    return best;
  }

  // --- Building shots -----------------------------------------------------

  private momentShot(op: Operator, m: Moment): Shot | null {
    const { people } = this.feed;
    // These may be filmed far away from whoever they are about.
    this.lookNear(m.kind === 'built' || m.kind === 'explore' || m.kind === 'ship' ? undefined : people[m.subjects[0]]);
    if (m.kind === 'birth') return this.birthShot(m);
    if (m.kind === 'winner') return this.winnerShot(m);
    if (m.kind === 'built') return this.builtShot(m);
    if (m.kind === 'revive') return this.reviveShot(m);
    if (m.kind === 'timber') return this.timberShot(m) ?? this.personShot(op, m.subjects.slice(0, 2), () => m.caption, m.score);
    if (m.kind === 'loot') return this.lootShot(op, m);
    if (m.kind === 'explore') return this.discoveryShot(m) ?? this.personShot(op, m.subjects.slice(0, 1), () => m.caption, m.score);
    if (m.kind === 'ship') return this.shipShot(m) ?? this.personShot(op, m.subjects.slice(0, 1), () => m.caption, m.score);
    const ids = [...m.subjects], first = people[ids[0]], { pose } = first;
    // Nobody gives away what is about to happen.
    const due = this.dueAt.get(m) ?? 0;
    const shot = this.personShot(op, ids, () => (ids.length === m.subjects.length && this.now >= due ? m.caption : sentence(first)), m.score);
    if (shot && ids.length > 1) {
      // Once they have finished, stay with the first of them and say what they are doing instead.
      const { rig } = shot;
      const begun = () => this.now >= due;
      shot.rig = { move(t, dt, out) { if (first.pose !== pose && begun()) ids.length = 1; rig.move(t, dt, out); } };
    }
    return shot;
  }

  /** A new continent that the main camera has to turn to. A fight that it leaves for this is taken up again afterwards. */
  private newLand(which: number): Waiting | undefined {
    return which === MAIN && !this.covering ? this.waiting.find((w) => isNewLand(w.moment)) : undefined;
  }

  /** Is somebody on this camera about to bring their tree down? */
  private fallsOn(op: Operator): Waiting | undefined {
    return this.waiting.find(({ moment: m }) => m.kind === 'timber' && m.subjects.some((id) => op.shot?.subjects.includes(id)));
  }

  private timberShot(m: Moment): Shot | null {
    const { id, at } = m.tree!;
    const tree = this.trees[id];
    const rig = tree && timberRig(this.around, tree, at);
    return rig && {
      kind: 'timber', subjects: m.subjects, rig, seconds: Math.max(2, at - this.feed.time) + TOPPLES + AFTER_THE_CRASH, weight: m.score + 20, wide: false, tagRange: 24,
      title: m.title, place: () => m.place, caption: () => m.caption,
    };
  }

  /** What the whole town has just finished, and then the names of those who built it. */
  private builtShot(m: Moment): Shot {
    const { id, floor } = m.built!;
    return {
      kind: 'built', subjects: [], rig: builtRig(this.around, id, floor), seconds: BUILT_SHOT, weight: 96, wide: true, tagRange: 0,
      title: m.title, place: () => m.place, caption: () => m.caption,
    };
  }

  /** Down to the clinic where most of those who died in the event come back. */
  private reviveShot(m: Moment): Shot {
    const { from, to } = backToLife(m.clinic ?? 0), seconds = 6.8;
    return { kind: 'revive', subjects: [], rig: glide(from, to, 44, seconds + 1), seconds, weight: 78, wide: true, tagRange: 34, place: () => m.place, caption: () => m.caption };
  }

  /** Face to face with the winner. Never gives up, because the title has to be up with somebody. */
  private winnerShot(m: Moment): Shot {
    const p = this.feed.people[m.subjects[0]];
    const rig = this.status.game && this.camera?.winner?.(p.id, this.around);
    if (rig) return { kind: 'winner', subjects: m.subjects, seconds: TITLE_FOR + 3.5, weight: 98, wide: false, tagRange: 30, title: m.title, rig, place: () => p.place, caption: () => m.caption };
    let radius = 6, height = this.isPacked(p) ? 5.5 : 1.7;
    // Winners who are still running come to a stop soon.
    const people = [...this.feed.people];
    people[p.id] = { ...p, speed: Math.min(p.speed, 1.2) };
    const around = { ...this.around, people };
    let angle = bestAngle(around, m.subjects, radius, height, { face: 1.5, push: 0.15, turn: 0.04, seconds: 10 });
    if (angle === null) {
      [radius, height] = [7, 6.5];
      angle = bestAngle(around, m.subjects, radius, height) ?? p.yaw;
    }
    return {
      kind: 'winner', subjects: m.subjects, seconds: TITLE_FOR + 3.5, weight: 98, wide: false, tagRange: 30, title: m.title,
      rig: orbit(this.around, m.subjects, { angle, radius, height, turn: 0.04, fov: 42, push: 0.15, seconds: 10 }),
      place: () => p.place, caption: () => m.caption,
    };
  }

  /** From the front and a little below, with room over their head for what they found. */
  private lootShot(op: Operator, m: Moment): Shot | null {
    const p = this.feed.people[m.subjects[0]];
    const { show } = p;
    // Once the results of the event have left the screen, so has the time for large titles about its medals.
    const title = m.medal && !this.status.results ? undefined : m.title;
    // The arena or a fight may have called them away.
    if (!show || show.until - this.feed.time < SHOW_LEFT) return null;
    const seconds = show.over - this.feed.time + (show.wears ? -0.3 : 0.8);
    const sweep = (this.around.random() < 0.5 ? -1 : 1) * 0.045;
    // Look at the space between their face and the find.
    const around = { ...this.around, lift: (id: number) => this.around.lift(id) + (title ? 0.38 : 0.48) };
    // They may still be turning round, or stepping out from behind a counter.
    const people = [...this.feed.people];
    people[p.id] = { ...p, x: show.x, z: show.z, yaw: show.facing, speed: 0 };
    const settled = { ...around, people };
    const caption = () => (this.feed.time < show.until || !show.wears ? m.caption : `${p.name} ${PUT_ON[ITEMS[show.item].slot]}`);
    const views = this.isPacked(p) ? [[7.2, 3.6], [7, 6.8]] : [[6.8, 0.1], [7, 1.5], [7.2, 3.6], [7, 6.8]];
    // Among trees or under a roof there may only be room to stand still, or closer by.
    const tight = [[5.5, 0.3, 46, 0], [4.2, 0.2, 52, 0], [4.2, 1.6, 52, 0]];
    for (const [radius, height, fov = 40, turn = sweep] of [...views, ...tight]) {
      const angle = bestAngle(settled, m.subjects, radius, height, { face: 1.8, turn, push: 0.1, seconds });
      if (angle === null) continue;
      return {
        kind: 'loot', subjects: m.subjects, seconds, weight: 90, wide: false, tagRange: 14, title,
        rig: orbit(around, m.subjects, { angle, radius, height, turn, fov, push: 0.1, seconds }),
        place: () => p.place, caption,
      };
    }
    // Under low branches: from where their face can be seen, but wide enough for the find over their head.
    const angle = bestAngle({ ...this.around, people }, m.subjects, 4.2, 0.2, { face: 1.8, push: 0.1, seconds });
    if (angle !== null) return {
      kind: 'loot', subjects: m.subjects, seconds, weight: 90, wide: false, tagRange: 14, title,
      rig: orbit(around, m.subjects, { angle, radius: 4.2, height: -0.2, turn: 0, fov: 54, push: 0.1, seconds }), place: () => p.place, caption,
    };
    // Hemmed in, as between two stalls: any view of them will do.
    const shot = this.personShot(op, m.subjects, caption, 90);
    return shot && { ...shot, kind: 'loot', seconds };
  }

  // --- Street fights ------------------------------------------------------

  /** The street fight that belongs on this camera now: the one it is on, or else the best new one. */
  private brawlToFilm(which: number): BrawlStatus | null {
    if (which === MAIN && this.covering) return null;
    const elsewhere = this.ops[1 - which].shot?.brawl;
    // The second camera takes over when an event has the main one, or when there are two fights. Otherwise it only gets those that aren't for the main one.
    const all = this.status.brawls.filter((b) => b.id !== elsewhere && b.ids.every((id) => this.feed.people[id].visible));
    const mine = all.find((b) => b.id === this.following[which]?.id);
    const open = all.filter((b) => (which === MAIN ? this.isForMain(b) : this.covering || elsewhere !== undefined || !this.isForMain(b)));
    if (mine && (which === MAIN || this.covering || elsewhere !== undefined || !this.isForMain(mine))) return mine;
    // Too late to join one that is all but over.
    return open.filter((b) => b.phase !== 'over').sort((a, b) => worthOf(b) - worthOf(a) + 40 * (Math.max(...b.ids.map((id) => this.lively(id))) - Math.max(...a.ids.map((id) => this.lively(id)))))[0] ?? null;
  }

  /** While somebody is around who chats, a fight between two residents is for the second camera. */
  private isForMain(b: BrawlStatus) { return !this.chatting || b.ids.some((id) => this.feed.people[id].chat); }

  private brawlMovedOn({ shot, age }: Operator, which: number): boolean {
    const b = this.status.brawls.find((o) => o.id === shot!.brawl);
    if (!b || !this.brawlToFilm(which)) return true;
    if (b.phase === 'over') return shot!.kind !== 'brawl-over' && this.feed.time - b.phaseAt > LAST_PUNCH;
    if (b.phase === 'fight' && shot!.kind === 'brawl-intro') return true;
    // The last punch is about to land.
    const next = this.feed.ahead?.status?.brawls.find((o) => o.id === b.id);
    return age >= shot!.seconds && b.phase === 'fight' && next?.phase !== 'over';
  }

  /** Two people who will be at each other's throats in a few seconds. */
  private get brewing(): BrawlStatus | null {
    if (this.covering || this.status.brawls.length) return null;
    return this.feed.ahead?.status?.brawls.find((b) => b.ids.every((id) => this.feed.people[id]?.visible) && this.areTogether(b.ids) && this.isForMain(b)) ?? null;
  }

  private areTogether(ids: readonly number[]) { const [a, b] = ids.map((id) => this.feed.people[id]); return !b || Math.hypot(a.x - b.x, a.z - b.z) < TOGETHER; }

  private brewingShot(op: Operator, b: BrawlStatus): Shot | null {
    const shot = this.personShot(op, [...b.ids], () => sentence(this.feed.people[b.ids[0]]), 92);
    return shot && { ...shot, kind: 'brewing', seconds: this.feed.ahead!.lead + 1 };
  }

  private brawlShot(which: number, b: BrawlStatus): Shot {
    const now = this.following[which];
    const shown = now?.id === b.id ? now.shown : 0;
    // The first blow is still in the air when the intro ends, so only shots of the fight itself count.
    this.following[which] = { id: b.id, shown: shown + (b.phase === 'fight' ? 1 : 0) };
    const kind = brawlPart(b, shown);
    const { rig, seconds } = brawlRig(kind, this.around, this.ground, b);
    const [left, right] = b.ids.map((id) => this.feed.people[id]);
    const { place } = left;
    return {
      kind, brawl: b.id, subjects: b.ids, rig, seconds, weight: 94, wide: false, tagRange: 14, place: () => place,
      caption: () => {
        const latest = this.status.brawls.find((o) => o.id === b.id);
        if (!latest || latest.winner === null) return b.mobs ? `${left.name} and ${right.name} let their mobs battle over ${b.about}` : `${left.name} and ${right.name} are fighting over ${b.about}`;
        const [w, l] = latest.winner ? [right, left] : [left, right];
        if (b.mobs) return `${w.name} beat ${l.name} in a mob battle over ${b.about}`;
        return `${w.name} knocked out ${l.name} over ${b.about}`;
      },
    };
  }

  /** The street fight on the main camera. */
  get brawl(): BrawlStatus | null { return this.status.brawls.find((b) => b.id === this.ops[MAIN].shot?.brawl) ?? null; }

  // --- At sea -------------------------------------------------------------

  /** The fight at sea, if it belongs on this camera now. The rules are those for street fights. */
  private seaFight(which: number): FightStatus | null {
    const { fight, ships } = this.status.sea;
    if (!fight || (which === MAIN && this.covering)) return null;
    if (this.ops[1 - which].shot?.sea === fight.id || (which === ALT && !this.covering)) return null;
    const age = this.feed.time - fight.phaseAt;
    if (fight.phase === 'over' && age > SEA_FIGHT_OVER) return null;
    if (this.afloat[which]?.id === fight.id) return fight;
    // Nobody leaves a street fight for it, and it is too late to join one that is over.
    if (fight.phase === 'over' || (this.ops[which].shot?.brawl !== undefined && this.brawlToFilm(which)) || !ships.some((s) => s.id === fight.ship)) return null;
    return this.now - this.lastAfloat > SEA_RESTS || this.feed.people.some((p) => p.aboard === fight.ship && p.player) ? fight : null;
  }

  private seaMovedOn({ shot, age, armsFor }: Operator, which: number): boolean {
    const f = this.seaFight(which);
    if (!f || f.id !== shot!.sea) return true;
    if (f.phase === 'over' && shot!.kind !== 'sea-over' && shot!.kind !== 'sea-lost') return this.feed.time - f.phaseAt > LAST_BROADSIDE;
    if (f.phase === 'fight' && shot!.story === 'sighted') return true;
    // Whoever we followed was knocked out or thrown overboard.
    if (f.phase === 'fight' && age > 2.5 && shot!.subjects.some((id) => !this.feed.people[id].visible || this.feed.people[id].pose === 'floored')) return true;
    // An arm of the kraken has come down in front of the camera, and it stays there.
    if (f.phase === 'fight' && age > 1 && armsFor > ARMS_MOST) return true;
    return age >= shot!.seconds;
  }

  private seaShot(which: number, f: FightStatus): Shot {
    const before = this.afloat[which], shown = before?.id === f.id ? before.shown : 0;
    this.afloat[which] = { id: f.id, shown: shown + (f.phase === 'fight' ? 1 : 0) };
    if (which === MAIN) this.lastAfloat = this.now;
    const kind = fightPart(f, shown, this.feed.time), { rig, seconds, subjects } = fightRig(kind, this.around, this.chart, f, this.feed.others);
    // The news of it has done its job, and what it says at the end goes over the picture.
    const news = this.waiting.filter(({ moment: m }) => m.kind === 'ship' && m.ship!.id === f.ship);
    this.waiting = this.waiting.filter((w) => !news.includes(w));
    const ship = this.status.sea.ships.find((s) => s.id === f.ship)?.name ?? 'the ship';
    return {
      kind, sea: f.id, subjects, rig, seconds, weight: 95, wide: false, tagRange: 26, story: f.phase, title: news.map((w) => w.moment.title).filter(Boolean).at(-1),
      place: () => 'At sea',
      caption: () => {
        const now = this.status.sea.fight, them = f.kind === 'kraken' ? 'The kraken' : f.name;
        if (now?.id !== f.id || now.result) return (now?.result ?? f.result) === 'lost' ? `${them} was too strong for ${ship}` : `The crew of ${ship} has won`;
        const p = this.feed.people[subjects[0]];
        return now.phase === 'sighted' ? (f.kind === 'kraken' ? `Something stirs beneath ${ship}` : `${them} is after ${ship}`) : p ? sentence(p) : `${them} against ${now.crew.total === 1 ? 'a lone sailor' : `a crew of ${now.crew.total}`}`;
      },
    };
  }

  /** The fight at sea on the main camera. */
  get seaBattle(): FightStatus | null {
    const { fight } = this.status.sea;
    return fight && this.ops[MAIN].shot?.sea === fight.id ? fight : null;
  }

  /** A launch, a departure or an arrival. */
  private shipShot(m: Moment): Shot | null {
    const { id, what } = m.ship!, scene = sceneRig(this.around, this.chart, id, what);
    return scene && { kind: `ship-${what}`, subjects: [], ...scene, weight: m.score, wide: false, tagRange: 40, title: m.title, place: () => m.place, caption: () => m.caption };
  }

  /** Up from a place that nobody has seen before, while the mist rolls back from it. */
  private discoveryShot(m: Moment): Shot | null {
    const { land, site } = m.look!, { x, y, z } = continentOf(land).sites[site ?? 0];
    const view = this.vistas.film('away', { name: m.place, x, y, z, reach: 20, top: 8 }, this.around, this.sees());
    return view && { kind: 'discovery', subjects: [], rig: view.rig, seconds: 10.5, weight: m.score, wide: true, tagRange: 60, title: m.title, place: () => m.place, caption: () => m.caption };
  }

  /** The newest continent, as far as people know it. */
  private newLandShot(op: Operator): Shot | null {
    const { land } = this.status.sea.explore, { random } = this.around;
    if (!land?.name || !land.opened.length || op.shot?.kind === 'new-land') return null;
    const { sites, x, z, r } = continentOf(land.id), part = sites[land.opened[Math.floor(random() * land.opened.length)].site];
    const kind = random() < 0.5 ? 'round' : random() < 0.5 ? 'away' : 'towards';
    const view = this.vistas.film(kind, random() < 0.3 ? { name: land.name, x, y: 0, z, reach: r * 0.6, top: 20 } : { ...part, name: land.name, reach: 45, top: 10 }, this.around, this.sees());
    return view && {
      kind: 'new-land', subjects: [], rig: view.rig, seconds: view.seconds, weight: 20, wide: true, tagRange: 90, place: () => land.name!,
      caption: () => `Discovered by ${land.by}. ${land.opened.length} of ${land.regions} regions explored`,
    };
  }

  /** How far one can see in this weather. */
  private sees() { return viewIn(weatherAt(this.feed.time - this.status.opened))[1]; }

  /** A ship on the open sea with people on it. */
  private sailShot(op: Operator): Shot | null {
    if (this.ops.some((o) => o.shot?.kind.startsWith('sail-'))) return null;
    const { random } = this.around, { sea } = this.status;
    const ships = sea.ships.filter((s) => s.crew && s.id !== sea.fight?.ship && s.stage in UNDER_WAY).map((s) => ({ s, key: random() * (3 + s.crew) })).sort((a, b) => b.key - a.key);
    const ship = ships[0]?.s, view = ship && sailRig(this.around, this.chart, ship.id, op.shot?.kind);
    return view ? {
      ...view, subjects: [], weight: 20, wide: true, tagRange: 40, place: () => (ship.stage === 'open-sea' || ship.stage === 'nearing' || ship.stage === 'departing' ? 'Beyond the map' : 'At sea'),
      caption: () => `${ship.name} ${(UNDER_WAY[ship.stage] ?? UNDER_WAY.returning)!(sea.explore.land?.name ?? 'something in the haze')} with ${ship.crew} aboard`,
    } : null;
  }

  // --- The arena ----------------------------------------------------------

  /** Has the fight in this shot ended, or is there a much better one? */
  private fightMovedOn({ shot, age }: Operator, which: number): boolean {
    const { left, phaseAt, spots } = this.fight!;
    const { cup } = this.status.battle!;
    if (which === MAIN && cup && cup.round !== this.roundOf) return true;
    // The rings were only on screen until somebody was ready.
    if (which === MAIN && cup && cup.rings <= 8 && shot!.kind === 'aerial-island' && age > 2 && spots.some((s) => s.kind === 'duel')) return true;
    if (which === MAIN && left === 2 && this.finalOf !== phaseAt && (!cup || cup.round === cup.of)) return age > 1.6;
    if (shot!.wide || shot!.kind === 'last-two' || age < SHORTEST + 1) return false;
    // Give a knockout time to land, unless the winner of it is already off to the next one.
    const pair = shot!.subjects.map((id) => this.feed.people[id]);
    if (pair.some((p) => p.pose === 'down')) return shot!.kind === 'duel' && pair.length === 2 && Math.hypot(pair[0].x - pair[1].x, pair[0].z - pair[1].z) > 6;
    const taken = this.takenFrom(which);
    const stories = this.battles(spots).sort((a, b) => b.worth - a.worth);
    const best = stories.find(({ s }) => !s.subjects.some((id) => taken.includes(id)));
    const mine = stories.find(({ s }) => s.subjects.includes(shot!.subjects[0]));
    // These two are filmed in a way that only suits what they were doing.
    if ((shot!.story === 'shoot' || shot!.story === 'chase' || shot!.story === 'close-call') && mine?.s.kind !== shot!.story) return true;
    return !!best && !this.isAboutTo({ shot } as Operator) && best.worth > (mine?.worth ?? 0) + BETTER;
  }

  private fightShot(op: Operator, which: number): Shot | null {
    const { left, spots } = this.fight!;
    const { people } = this.feed;
    const { random } = this.around;
    if (which === MAIN) {
      const { field, venue, entered } = this.status.battle!;
      if (op.shot?.opening && venueOf(venue).dash(field) > 0) return {
        kind: 'arena-dash', subjects: [], seconds: DASH, weight: 80, wide: true, tagRange: 60, rig: dashRig(field), place: () => this.grounds.name,
        caption: () => 'Everybody runs for a weapon', title: { text: 'Run for a weapon!', note: `${entered.toLocaleString('en')} fighters, nothing in their hands` },
      };
      const { cup } = this.status.battle!;
      if (cup && cup.round !== this.roundOf) {
        this.roundOf = cup.round;
        const { round, of, rings } = cup, final = round === of;
        if (!final) return {
          kind: 'cup-round', subjects: [], seconds: round === 1 ? DASH : 4, weight: 80, wide: true, tagRange: 60, place: () => this.grounds.name,
          rig: round === 1 ? dashRig(field) : islandRig(random, { ...field, r: cupReach(rings) }, false),
          caption: () => this.stillIn(), title: { text: roundName(cup), note: rings > 4 ? `${rings.toLocaleString('en')} duels at once` : `The last ${left}` },
        };
      }
      const last = this.lastTwo();
      if (last) return last;
      // With a few duels left, they are the show.
      if (left > FEW && !(cup && cup.rings <= 4) && this.sinceWide >= (this.grounds.cliffs ? 3 : BETWEEN_WIDE) + Math.floor(random() * 2)) return this.islandShot(op);
    }
    const taken = this.takenFrom(which);
    const ranked = this.battles(spots)
      .filter(({ s }) => s.subjects.every((id) => !taken.includes(id) && this.mayFilm(which, people[id])))
      // The second camera likes the quiet ones: someone in a bush, someone running for a crate.
      // Neither of them likes the same thing twice in a row.
      .map(({ s, worth }) => ({ s, worth: worth * (which === ALT && s.kind === 'duel' ? 0.6 : 1) - (s.kind === op.shot?.story ? 16 : 0) + this.turn(s.subjects) + random() * 8 }))
      .sort((a, b) => b.worth - a.worth);
    // Nothing much is going on yet, so there is time for the land.
    if (which === MAIN && this.grounds.cliffs && left > 12 && !op.shot?.wide && (ranked[0]?.s.score ?? 0) < 44 && random() < 0.4) return this.islandShot(op);
    for (const { s } of ranked.slice(0, 5)) {
      const shot = this.pairShot(s) ?? this.personShot(op, s.subjects.slice(0, 1), () => this.latest(s), s.score);
      if (shot) return { ...shot, story: s.kind };
    }
    return which === MAIN ? this.islandShot(op) : null;
  }

  /** What goes on in a battle. Two who are about to fight have to be close to each other already, or they don't fit in one picture. */
  private battles(spots: readonly Spot[]) {
    return this.stories(spots, this.fightAhead?.spots).filter(({ s }) => spots.includes(s) || this.areTogether(s.subjects));
  }

  /** Once in every battle, the last two get an introduction, and the camera stays for the whole of their fight. */
  private lastTwo(): Shot | null {
    const { left, phaseAt } = this.fight!, { cup, field } = this.status.battle!, { people } = this.feed;
    if (left !== 2 || this.finalOf === phaseAt || (cup && cup.round !== cup.of)) return null;
    const pair = people.filter((p) => p.inEvent && p.visible && p.pose !== 'down').map((p) => p.id);
    const shot = pair.length === 2 && this.duelShot(pair, () => this.fightCaption(pair, `${people[pair[0]].name} or ${people[pair[1]].name}`), 90, true);
    if (!shot) return null;
    this.finalOf = phaseAt;
    return { ...shot, kind: 'last-two', ...(cup ? { rig: finalRig(this.around.random, field), seconds: 8.5 } : { seconds: 14 }), title: { text: cup ? 'The final' : 'The last two', note: `${people[pair[0]].name} and ${people[pair[1]].name}` } };
  }

  /** Two people in one picture, in the way that suits what they are up to. */
  private pairShot(s: Spot): Shot | null {
    if (s.subjects.length < 2) return null;
    this.lookNear(this.feed.people[s.subjects[0]]);
    if (s.kind === 'close-call') {
      const rig = closeCallRig(this.around, s.subjects);
      return rig && { kind: 'close-call', subjects: s.subjects, rig, seconds: 7 + this.around.random() * 3, weight: s.score, place: () => this.grounds.name, caption: () => this.latest(s), tagRange: 70, wide: false };
    }
    const rig = s.kind === 'shoot' ? archerRig(this.around, s.subjects) : s.kind === 'chase' ? chaseRig(this.around, s.subjects) : null;
    const caption = () => this.latest(s);
    if (!rig) return this.duelShot(s.subjects, caption, s.score);
    return { kind: s.kind === 'shoot' ? 'archer' : 'chase', subjects: s.subjects, rig, seconds: 8 + this.around.random() * 4, weight: s.score, place: () => this.grounds.name, caption, tagRange: 30, wide: false };
  }

  /** What the people in a shot are doing by now. */
  private latest({ subjects, caption }: Spot): string {
    const { battle } = this.status;
    const now = battle?.spots.find((s) => s.subjects[0] === subjects[0]) ?? battle?.spots.find((s) => s.subjects.includes(subjects[0]));
    return this.fightCaption(subjects, now?.caption ?? (subjects.length > 1 ? caption : sentence(this.feed.people[subjects[0]])));
  }

  private duelShot(ids: number[], caption: () => string, weight: number, always = false): Shot | null {
    this.lookNear(this.feed.people[ids[0]]);
    const rig = duelRig(this.around, ids, always);
    return rig && { kind: 'duel', subjects: ids, rig, seconds: 9 + this.around.random() * 4, weight, place: () => this.grounds.name, caption, tagRange: 26, wide: false };
  }

  private fightCaption(ids: number[], otherwise: string): string {
    const loser = ids.map((id) => this.feed.people[id]).find((p) => p.pose === 'down');
    if (!loser) return otherwise;
    // The list is short, so in a crowd they may be gone from it already.
    const out = this.status.arena?.knockouts.find((k) => k.name === loser.name), other = ids.map((id) => this.feed.people[id]).find((p) => p.pose !== 'down');
    const by = out ? out.by : other?.name;
    return by ? `${by} knocked out ${loser.name}` : out ? `The storm got ${loser.name}` : `${loser.name} is out`;
  }

  // --- Games such as hide and seek ----------------------------------------

  /** The invitation, the countdown, and then whatever the game itself opens with. */
  private gameOpening(part: string): Shot {
    const { name, command, startsAt } = this.status.event!;
    const camera = this.camera, meets = camera?.meets ?? TOWN;
    const latest = () => this.status.game;
    if (part.startsWith('bus-')) {
      const { rig, place, caption } = busShot(part as BusPart, this.around, this.status.trip!);
      return { kind: part, subjects: [], seconds: 99, weight: 100, wide: true, tagRange: 34, opening: part, rig, place: () => place, caption: () => caption, titled: () => null };
    }
    const own: GamePart = part === 'game-call'
      ? { rig: camera?.invites?.(CALL) ?? lookRound(meets, CALL), place: meets.place, caption: () => name, title: () => ({ text: name, note: `Type ${command} to join in` }) }
      : part === 'game-countdown'
        ? { rig: camera?.arrives?.(COUNTDOWN) ?? comeDown(meets, COUNTDOWN), place: meets.place, caption: () => name, title: () => ({ text: name, note: `Starts in ${Math.max(1, Math.ceil(startsAt - this.feed.time))}` }) }
        : camera!.part(part, latest()!, this.around);
    const subjects = own.subjects ?? [];
    return {
      kind: `game-${part}`, subjects, seconds: 99, weight: 100, wide: !subjects.length, tagRange: 60, opening: part, rig: own.rig,
      place: () => own.place, caption: () => (latest() ? own.caption(latest()!) : name), titled: () => (latest() && own.title?.(latest()!)) || null,
    };
  }

  /** Remembers how old the stories of a game are, also of those that can't have a title yet. */
  private hearNews() {
    if (!this.play) return;
    const { startsAt } = this.status.event!;
    if (this.told.of !== startsAt) {
      this.told = { of: startsAt, titles: new Set() };
      this.heard.clear();
    }
    for (const { title } of this.play.spots) if (title && !this.heard.has(title.text)) this.heard.set(title.text, this.now);
  }

  /** A spot whose title everybody has yet to see, if this is the time for it. It goes on the main camera at once. */
  private get news(): GameSpot | undefined {
    const { banner, now } = this;
    if (!banner.isRead(now)) return undefined;
    const quiet = banner.isQuiet(now), { titles } = this.told;
    return this.play!.spots.find(({ title, score, subjects }) => title && !titles.has(title.text)
      && (score >= CLIMAX || (quiet && now - this.heard.get(title.text)! < STILL_NEWS)) && subjects.every((id) => this.feed.people[id].visible));
  }

  /** What goes on in a game, and its chatters, whom the game may not have thought of: those to whom something is about to happen, and a few more who just do what everybody does. */
  private plays(game: GameStatus): { s: GameSpot; worth: number }[] {
    const stories = this.stories(game.spots, this.gameAhead?.spots), told = new Set(stories.map(({ s }) => s.subjects[0]));
    const mine: { s: GameSpot; worth: number }[] = [];
    for (const p of this.feed.people) {
      if (!p.chat || !p.inEvent || !p.visible || told.has(p.id) || p.pose === 'cheer' || this.lively(p.id) < IS_CHATTING) continue;
      // Whoever lies there already is out of it for now.
      if ((this.deeds.get(p.id)?.in ?? 1) < IN_TIME) continue;
      mine.push({ s: { kind: 'chatter', subjects: [p.id], score: CHATTER_BUSY, caption: '' }, worth: CHATTER_BUSY + this.tension([p.id]) });
    }
    return [...stories, ...mine.sort((a, b) => b.worth + this.turn(b.s.subjects) - a.worth - this.turn(a.s.subjects)).slice(0, 3)];
  }

  private playMovedOn(op: Operator, which: number): boolean {
    const { shot, age } = op;
    // They are in the picture already, because the camera saw it coming.
    if (which === MAIN && !shot!.wide && shot!.story && shot!.story === this.news?.kind) this.announce(op, shot!.subjects);
    if (which === MAIN && this.news && (age > JUST_BEGUN || shot!.wide)) return true;
    // Give a title time to be read.
    if (shot!.title || age < SHORTEST) return false;
    const taken = this.takenFrom(which), stories = this.plays(this.play!);
    const best = stories.filter(({ s }) => s.subjects.every((id) => !taken.includes(id) && this.mayFilm(which, this.feed.people[id]))).reduce((a, { worth }) => Math.max(a, worth), 0);
    // Everybody together is a picture to stay with, for anything but the best.
    if (shot!.wide) return which === MAIN && !!this.feed.ahead && !this.camera?.holds && age > TAKE_IT_IN - 1 && best >= CANT_MISS;
    if (this.isAboutTo(op)) return false;
    const mine = stories.filter(({ s }) => s.subjects.includes(shot!.subjects[0])).reduce((a, { worth }) => Math.max(a, worth), 0);
    return best > mine + BETTER;
  }

  /** One of the spots that the game has reported. */
  private spotShot(op: Operator, which: number, s: GameSpot): Shot | null {
    const { people } = this.feed, coming = !this.play?.spots.some((o) => o.subjects[0] === s.subjects[0] && o.kind === s.kind);
    const caption = () => {
      const now = this.status.game?.spots.find((o) => o.subjects[0] === s.subjects[0] && o.kind === s.kind);
      const first = people[s.subjects[0]];
      // Nobody gives away what is about to happen.
      return now?.caption ?? (this.ops[which].age < 2.5 && !coming && s.caption ? s.caption : sentence(first));
    };
    this.lookNear(people[s.subjects[0]]);
    const rig = this.camera?.spot?.(s, this.play!, this.around);
    if (rig) return { kind: `game-${s.kind}`, subjects: s.subjects, rig, seconds: s.seconds ?? 7 + this.around.random() * 3, weight: s.score, wide: false, tagRange: 26, place: () => people[s.subjects[0]].place, caption, story: s.kind };
    const shot = this.personShot(op, s.subjects, caption, s.score) ?? (s.subjects.length > 1 ? this.personShot(op, s.subjects.slice(0, 1), caption, s.score) : null);
    return shot && { ...shot, story: s.kind };
  }

  private playShot(op: Operator, which: number): Shot | null {
    const { people } = this.feed, { random } = this.around, game = this.play!, camera = this.camera;
    const wide = (about?: GameSpot): Shot | null => {
      if (!camera) return null;
      this.lookNear(undefined);
      const own = camera.wide(game, this.around, about), crowd = about || camera.holds ? null : crowdShot(game, this.around), { seconds, place, tagRange, caption } = { ...own, ...crowd }, rig = crowd?.rig ?? own.rig;
      return { kind: crowd ? 'game-crowd' : 'game-wide', subjects: [], seconds, weight: 20, wide: true, tagRange, rig, place: () => place, caption: () => (this.status.game ? caption(this.status.game) : '') };
    };
    const film = (s: GameSpot) => this.spotShot(op, which, s);
    const news = which === MAIN ? this.news : undefined;
    const holds = which === MAIN && camera?.holds;
    if (news) {
      this.told.titles.add(news.title!.text);
      // With no clear view of them, the title goes over the wide shot.
      const shot = holds ? wide(news) : film(news) ?? wide();
      if (shot) return { ...shot, title: news.title, titleFor: readingTime(news.title!) + 1, seconds: Math.max(shot.seconds, 7) };
    }
    const taken = this.takenFrom(which);
    const stories = this.plays(game).filter(({ s }) => s.subjects.every((id) => !taken.includes(id) && this.mayFilm(which, people[id])));
    const cantMiss = this.sinceWide <= BETWEEN_WIDE + 1 && stories.some(({ worth }) => worth >= CANT_MISS);
    if (holds || (which === MAIN && !cantMiss && this.sinceWide >= BETWEEN_WIDE + Math.floor(random() * 2))) {
      const shot = wide();
      if (shot) return shot;
    }
    const ranked = stories
      .map(({ s, worth }) => ({ s, worth: worth - (s.kind === op.shot?.story ? 14 : 0) + this.turn(s.subjects) + random() * 6 }))
      .sort((a, b) => b.worth - a.worth);
    for (const { s } of ranked.slice(0, 5)) {
      const shot = film(s);
      if (shot) return shot;
    }
    return which === MAIN ? wide() : null;
  }

  /** The circle that most of the fighters are in. */
  private crowded(): Circle {
    const all = this.feed.people.filter((p) => p.health !== null && p.inEvent && p.visible && p.pose !== 'down');
    if (!all.length) return this.status.battle!.field;
    const x = all.reduce((sum, p) => sum + p.x, 0) / all.length, z = all.reduce((sum, p) => sum + p.z, 0) / all.length;
    const far = all.map((p) => Math.hypot(p.x - x, p.z - z)).sort((a, b) => a - b);
    return { x, z, r: Math.max(12, far[Math.floor((far.length - 1) * 0.8)] + 4) };
  }

  /** All of the battlefield, so people can see who is left and where the storm is. */
  private islandShot(op: Operator): Shot {
    const { random } = this.around;
    const { storm, cup, field, venue } = this.status.battle!;
    const circle = storm ? circleAt(storm, this.feed.time + 3) : cup ? { ...field, r: cupReach(cup.rings) } : this.crowded();
    const { wild } = venueOf(venue);
    if (wild && circle.r > 40 && op.shot?.kind !== 'island-flight' && random() < 0.6) {
      const seconds = 7 + random() * 2, flight = valleyRig(random, this.grounds, wild, circle, seconds);
      if (flight) return { kind: 'island-flight', subjects: [], seconds, weight: 20, wide: true, tagRange: 60, rig: flight, place: () => this.grounds.name, caption: () => `${this.stillIn()}. This is ${wild.nameOf(op.pose.at)}` };
    }
    const kinds = (['aerial-island', 'island-above', 'island-stands'] as const).filter((k) => (cup ? k !== 'island-above' : k !== op.shot?.kind) && (k !== 'island-stands' || (circle.r > 24 && this.grounds === ISLAND)));
    const kind = kinds[Math.floor(random() * kinds.length)];
    return {
      kind, subjects: [], seconds: 6 + random() * 2, weight: 20, wide: true, tagRange: 120,
      rig: kind === 'island-stands' ? standsRig(random, circle) : islandRig(random, circle, kind === 'island-above', this.grounds.cliffs ? 240 : 140), place: () => this.grounds.name,
      caption: () => this.stillIn(),
    };
  }

  private stillIn(): string {
    const { battle } = this.status;
    return battle ? `${battle.left.toLocaleString('en')} of ${battle.entered.toLocaleString('en')} are still ${battle.cup ? `in the ${battle.prize}` : 'standing'}` : '';
  }

  private birthShot(m: Moment): Shot | null {
    // Plan for where they will land, not for up in the air where nothing is in the way.
    const landed = { ...this.around, lift: () => 0 };
    const angle = bestAngle(landed, m.subjects, 9.5, 1, { face: 0.4, turn: 0.05, seconds: 9, push: 0.28 });
    if (angle === null) return null;
    const p = this.feed.people[m.subjects[0]];
    return {
      kind: 'birth', subjects: m.subjects, seconds: 9, weight: 92, wide: false, tagRange: 30,
      rig: orbit(this.around, m.subjects, { angle, radius: 9.5, height: 1, turn: 0.05, fov: 42, push: 0.28, seconds: 7 }),
      place: () => p.place, caption: () => m.caption,
    };
  }

  /** Are people here standing shoulder to shoulder, so that a camera at head height would sit among heads? */
  private isPacked(at: { x: number; z: number }) {
    let near = 0;
    for (const p of this.feed.people) if (p.visible && Math.hypot(p.x - at.x, p.z - at.z) < 3) near++;
    return near > PACKED;
  }

  private personShot(op: Operator, ids: number[], caption: () => string, weight: number): Shot | null {
    const s = this.around;
    const { random } = s;
    const p = this.feed.people[ids[0]];
    this.lookNear(p);
    // Between events the main camera likes to show where in the world somebody is, and gets close only now and then.
    const roomy = op === this.ops[MAIN] && !this.covering;
    const seconds = 8 + random() * (roomy ? 2.5 : 5);
    if (p.aboard !== null) {
      const rig = deckRig(s, this.chart, p.id, this.feed.others, { seconds });
      return rig && { kind: 'deck', subjects: ids.slice(0, 1), rig, seconds, weight, place: () => p.place, caption, tagRange: 20, wide: false };
    }
    if (p.seat) return this.rideShot(op, p, p.seat, caption, weight);
    if (isInPool(p)) return { kind: 'pool', subjects: ids.slice(0, 1), rig: skaterRig(s, p.id), seconds: 7 + random() * 3, weight, place: () => p.place, caption, tagRange: 24, wide: false };
    const turn = (random() < 0.5 ? -1 : 1) * (0.05 + random() * 0.07);
    const f = focusOf(s, ids, new THREE.Vector3());

    const circling = (radius: number, height: number, fov: number, more: { push?: number; rise?: number; turn?: number } = {}) => () => {
      const spin = more.turn ?? turn;
      const angle = bestAngle(s, ids, radius, height, { turn: spin, seconds, push: more.push, rise: more.rise });
      return angle === null ? null : orbit(s, ids, { angle, radius, height, turn: spin, fov, push: more.push, rise: more.rise, seconds });
    };
    const alongside = (angle: number, radius: number, height: number, fov: number) => () => {
      const at = (yaw: number, ahead: number) => new THREE.Vector3(f.x + Math.sin(p.yaw) * ahead + Math.sin(yaw) * radius, f.y + height, f.z + Math.cos(p.yaw) * ahead + Math.cos(yaw) * radius);
      const clear = [0, 5, 10].every((ahead) => {
        const eye = at(p.yaw + angle, ahead);
        return openAir(s.blockers, eye) && clearView(s.blockers, eye, { x: f.x + Math.sin(p.yaw) * ahead, y: f.y, z: f.z + Math.cos(p.yaw) * ahead });
      });
      return clear ? escort(s, p.id, { angle, radius, height, fov }) : null;
    };
    const planted = () => {
      const radius = 9 + random() * 5;
      const angle = bestAngle(s, ids, radius, 1.6);
      return angle === null ? null : tripod(s, ids, { x: f.x + Math.sin(angle) * radius, y: Math.max(0.9, f.y + 0.6), z: f.z + Math.cos(angle) * radius }, 3.2);
    };

    const fromAfar: [string, number, () => Rig | null][] = roomy ? [
      ['afar', 2.6, circling(19, 12, 40, { push: 0.15, turn: turn * 0.5 })],
      ['descend', 1.8, circling(34, 24, 42, { push: 0.68, rise: -18, turn: turn * 0.5 })],
      ['leave', 1.8, circling(7, 2, 42, { push: -4, rise: 22, turn: turn * 0.5 })],
    ] : [];
    const near = roomy ? 0.45 : 1;
    const side = random() < 0.5 ? 1 : -1;
    const withDog = (kind: SneakShot): [string, number, () => Rig | null] => [kind, 2, () => sneakRig(kind, s, p.id)];
    const withAnimal = (kind: TameShot): [string, number, () => Rig | null] => [kind, kind === 'tame-side' ? 3 : 1.5, () => tameRig(kind, s, p.id, () => creatureWith(p, this.status.wilds.herd, this.feed.time))];
    const options: [string, number, () => Rig | null][] = ids.length === 1 && isSneaking(p)
      ? [...fromAfar.slice(0, 1), withDog('sneak-shoulder'), withDog('sneak-dog'), withDog('sneak-gate'), ['drone', 0.7, circling(10, 7.5, 40, { push: 0.15 })]]
      : ids.length === 1 && isTaming(p)
      ? [...fromAfar.slice(0, 1), withAnimal('tame-side'), withAnimal('tame-face'), withAnimal('tame-shoulder'), ['drone', 0.5, circling(9, 5.6, 40, { push: 0.15 })]]
      : this.isPacked(f)
      ? [...fromAfar, ['drone', 2, circling(8.4, 8.4, 40, { push: 0.15 })], ['crane', 1, circling(7.4, 6, 40, { rise: 5 })]]
      : ids.length > 1
      ? [...fromAfar, ['two-shot', 3 * near, circling(6.2, 1, 42, { push: 0.12 })], ['drone', 1.5, circling(9.5, 5.2, 40, { push: 0.2 })], ['orbit', 2 * near, circling(7.6, 2.2, 42, { turn: turn * 1.6 })]]
      : p.speed > 0
        ? [...fromAfar, ['follow', 2 * near, alongside(Math.PI + side * 0.35, 7.4, 2.5, 48)], ['lead', 2 * near, alongside(side * 0.5, 7.4, 1.2, 44)], ['beside', 1.5 * near, alongside(side * 1.4, 8, 1.3, 43)], ['drone', 2, circling(11, 7.5, 40)], ['pan', 1.5 * near, planted]]
        : [...fromAfar, ['close', 2 * near, circling(6.2, 0.7, 39, { push: 0.1 })], ['orbit', 2 * near, circling(7.6, 2.3, 42, { turn: turn * 1.4 })], ['drone', 2, circling(11, 6.5, 40, { push: 0.2 })], ['crane', 1.5, circling(7, 0.8, 43, { rise: 5, push: -0.5 })], ['still', near, planted]];

    // A contest has shots of its own, and they come up more often than all the others together.
    const { contest } = this;
    if (contest && op === this.ops[MAIN] && ids.length === 1) options.push(...contest.person(s, p.id).map(([kind, chance, make]): (typeof options)[number] => [kind, chance * 4, make]));

    // Try them in a random order that favours the likelier ones and avoids repeating the last move.
    const order = options
      .map(([kind, chance, make]) => ({ kind, make, key: random() ** (1 / (kind === op.shot?.kind ? chance * 0.15 : chance)) }))
      .sort((a, b) => b.key - a.key);
    for (const { kind, make } of order) {
      const rig = make();
      if (rig) return { kind, subjects: ids, rig, seconds, weight, place: () => p.place, caption, tagRange: 32, wide: false };
    }
    // Closed in on all sides: look down from above.
    for (const height of [9, 14]) {
      const angle = bestAngle(s, ids, 7, height);
      if (angle !== null) return { kind: 'above', subjects: ids, rig: orbit(s, ids, { angle, radius: 7, height, turn, fov: 40, seconds }), seconds, weight, place: () => p.place, caption, tagRange: 32, wide: false };
    }
    return null;
  }

  /** With somebody who is on a ride at Whirligig Pier. */
  private rideShot(op: Operator, p: Person, seat: Seat, caption: () => string, weight: number): Shot | null {
    const s = this.around, seconds = rideSeconds(seat, this.feed.time, s.random);
    const kind = pickWeighted(s.random, rideShots(seat).map(([k, chance]) => [k, k === op.shot?.kind ? chance * 0.2 : chance] as const)), rig = rideRig(kind, s, p);
    return rig && { kind, subjects: [p.id], rig, seconds, weight, place: () => p.place, caption, tagRange: 24, wide: false };
  }

  /** The rollercoaster, whoever is on it. */
  private coasterShot(op: Operator): Shot | null {
    const train = op.shot?.kind === 'coaster' ? null : thrill(this.feed.people, this.feed.time);
    if (train === null) return null;
    const riders = this.feed.people.filter((p) => p.seat?.ride === 'coaster' && unitOf(p.seat) === train).length;
    return { kind: 'coaster', subjects: [], seconds: 10, weight: 20, wide: true, tagRange: 30, rig: this.around.random() < 0.65 ? chase(this.around, train) : facingRiders(this.around, train), place: () => PLACE_NAMES.park, caption: () => `${riders} ${riders === 1 ? 'person is' : 'people are'} on the Sea Serpent` };
  }

  private wideShot(op: Operator, which: number): Shot | null {
    const { random } = this.around;
    const covering = this.covering && which === MAIN;
    if (covering && this.status.battle) return this.islandShot(op);
    if (!covering && random() < SAILS) {
      const sail = this.sailShot(op);
      if (sail) return sail;
    }
    if (covering && this.play) return this.playShot(op, which);
    if (!covering && random() < (this.status.sea.ships.some((s) => s.stage === 'anchored') ? 0.4 : 0.07)) {
      const land = this.newLandShot(op);
      if (land) return land;
    }
    if (!covering && random() < THRILLS) {
      const coaster = this.coasterShot(op);
      if (coaster) return coaster;
    }
    // Between events the main camera mostly takes to the air.
    if (which === MAIN && !covering && !op.shot?.kind.startsWith('aerial') && random() < TO_THE_AIR) return this.aerialShot();
    if (!covering) {
      const ride = this.rayShot(op) ?? this.trainShot(op);
      if (ride) return ride;
    }
    const { contest } = this;
    if (which === MAIN && contest && random() < CONTEST_OWN) {
      const { rig, number } = contestWide(contest, this.around, this.contestShot);
      this.contestShot = number;
      return { ...this.placeShot(this.status.event!.places[0], false), kind: `contest-${number}`, rig, seconds: 7.5 + random() * 1.5, tagRange: 60 };
    }
    const other = this.ops[1 - which].shot?.place();
    const crowd = new Map<string, number>();
    for (const p of this.feed.people) if (p.visible) crowd.set(p.place, (crowd.get(p.place) ?? 0) + 1);
    const places = (Object.keys(PLACE_NAMES) as PlaceId[])
      .filter((id) => (this.covering ? this.isVenue(PLACE_NAMES[id]) === covering : true) && (crowd.get(PLACE_NAMES[id]) ?? 0) > 0)
      .filter((id) => covering || (PLACE_NAMES[id] !== other && PLACE_NAMES[id] !== op.shot?.place()))
      .map((id) => ({ id, key: random() * (2 + Math.min(10, crowd.get(PLACE_NAMES[id])!)) }))
      .sort((a, b) => b.key - a.key);
    if (places.length) return this.placeShot(places[0].id, covering);
    // Nobody has turned up yet: film the place itself.
    return covering ? this.placeShot(this.status.event!.places[0], false) : null;
  }

  private placeShot(id: PlaceId, faces: boolean): Shot {
    const { random } = this.around;
    const seconds = 8 + random() * 3;
    const { time } = this.feed;
    const trainIsNear = trainIn('town', time) !== null || trainIn('town', time + seconds) !== null;
    const camping = id === 'beach' && !faces && this.feed.people.some((p) => p.pose === 'sleep');
    const options = camping ? [CAMPFIRE_AT_NIGHT] : id === 'station' && trainIsNear ? [STATION_WITH_TRAIN] : [...(isBiome(id) ? gladeShots(this.homes.filter((g) => g.biome === id && !g.isle && !g.place)) : PLACE_SHOTS[id]), ...((faces && FACE_SHOTS[id]) || [])];
    const { from, to } = options[Math.floor(random() * options.length)];
    const name = PLACE_NAMES[id];
    return {
      kind: `place-${id}`, subjects: [], seconds, weight: 20, wide: true, tagRange: 45,
      rig: glide(from, to, 42, seconds + 1), place: () => name,
      caption: () => {
        const { live } = this.status;
        if (live?.scores.length && this.isVenue(name)) return `${live.name}: ${live.scores[0].name} leads with ${live.scores[0].score}`;
        const n = this.feed.people.filter((p) => p.visible && p.place === name).length;
        return n > 1 ? `${n} people are here` : '';
      },
    };
  }

  private aerialShot(): Shot {
    const { kind, rig, seconds, place, seen } = pickAerial(this.around, this.flown, this.vistas, this.sees());
    this.flown = [seen, ...this.flown].slice(0, REMEMBERS);
    return {
      kind, rig, seconds, subjects: [], weight: 10, wide: true, tagRange: 170,
      place: () => place,
      caption: () => {
        const { residents, players, asleep } = this.status.population;
        const { abed } = this.status;
        const up = residents + players - asleep - abed;
        if (abed > up) return `${abed.toLocaleString('en')} are asleep, ${up.toLocaleString('en')} are still up`;
        const awake = players - asleep;
        return awake ? `${awake} ${awake === 1 ? 'player' : 'players'} and ${residents} residents` : `${residents} residents`;
      },
    };
  }

  private trainShot(op: Operator): Shot | null {
    const { random } = this.around;
    const train = rollingTrain(this.feed.time, 8);
    if (train === null || op.shot?.kind === 'train' || this.ops.some((o) => o.shot?.kind === 'train')) return null;
    // From close enough to see who sits on the open carriages, or from higher up.
    const look = { up: random() < 0.6 ? 0.3 : 0.55, fov: 40, seconds: 8 };
    // All along the way that it will go.
    const along = new Set([0, 2, 4, 6, 8].flatMap((t) => this.standingNear(carAt(trainAt(this.feed.time + t, train).s, 0))));
    const from = sideOfTrain({ ...this.around, blockers: [...along] }, train, look);
    if (from === null) return null;
    const rig = besideTrain(this.around, train, { ...look, from });
    return { kind: 'train', subjects: [], seconds: 8, weight: 20, wide: true, tagRange: 45, rig, place: () => ON_TRAIN, caption: () => '' };
  }

  /** Out over the sea with whoever is on their way to Last Laugh Island. */
  private rayShot(op: Operator): Shot | null {
    const { random } = this.around, { time } = this.feed, seconds = 9;
    if (random() < 0.5 || this.ops.some((o) => o.shot?.kind === 'ray')) return null;
    if (op.shot?.kind === 'ray') return null;
    const flying = RAY_LINES.flatMap((line) => Array.from({ length: raysOn(line) }, (_, i) => ({ line, i, now: rayAt(time, i, line) })))
      .filter(({ line, i, now }) => !now.at && now.speed > 14 && now.left > seconds + 6 && this.feed.people.some((p) => p.carried?.by === line && p.carried.train === i));
    if (!flying.length) return null;
    const { line, i: ray, now } = pick(random, flying), next = { lake: 'Last Laugh Island', snow: 'the Snowfields', red: 'the Red Lands', dunes: 'the Dunes', roost: 'the town', forsnow: 'the town', forred: 'the town', fordunes: 'the town' }[now.to];
    return { kind: 'ray', subjects: [], seconds, weight: 20, wide: true, tagRange: 40, rig: besideRay(this.around, line, ray, random() < 0.5 ? 1 : -1), place: () => ON_RAY, caption: () => `Next stop: ${next}` };
  }

  // --- Telling the screen -------------------------------------------------

  /** Goes up with every cut on the main camera. */
  get shotNumber() { return this.ops[MAIN].number; }

  /** In a fight, whoever walks between the camera and the fighters isn't drawn in that picture. In other shots, that is whoever stands right at the lens. */
  clearing(which: 'main' | 'alt'): Clearing { return this.clearingOf(this.ops[which === 'main' ? MAIN : ALT]); }
  private clearingOf({ shot, camera }: Operator): Clearing {
    if (!shot || !shot.subjects.length) return NO_CLEARING;
    const people = shot.subjects.map((id) => this.feed.people[id]), [first] = people;
    // Whoever sits beside somebody on a ride or a ship belongs in the picture.
    if (shot.brawl === undefined && !(this.fight && first.inEvent)) return first.seat || first.carried || first.stall || first.aboard !== null ? NO_CLEARING : clearingAtLens(camera, people);
    // The ring round a street fight is open towards the camera, so whoever is in front of it is only passing by.
    return clearingRound(camera, people, shot.brawl === undefined ? 0 : 0.6);
  }

  onScreen(which: 'main' | 'alt'): number[] { return this.ops[which === 'main' ? MAIN : ALT].tagged; }

  /** The kind of shot on a camera, and who it is about. */
  showing(which: 'main' | 'alt') {
    const { kind, subjects } = this.ops[which === 'main' ? MAIN : ALT].shot!;
    return { kind, subjects };
  }

  info(which: 'main' | 'alt', dt: number): CameraInfo {
    const i = which === 'main' ? MAIN : ALT;
    const op = this.ops[i];
    op.tagTimer -= dt;
    if (op.tagTimer <= 0) {
      op.tagTimer = 0.3;
      op.tagged = this.chooseTags(op, i);
      // Being in the background counts as being seen, but only a little.
      for (const id of op.tagged) this.lastSeen[id] = Math.max(this.lastSeen[id] ?? -UNSEEN_MATTERS, this.now - UNSEEN_MATTERS * 0.6);
    }
    const tags = op.tagged.map((id) => this.tag(op, this.feed.people[id])).filter((t): t is NameTag => t !== null);
    const caption = op.shot!.caption(), who = this.feed.people[op.shot!.subjects[0]];
    // Somebody may walk out of the picture during a slow shot. Their name goes with them.
    const gone = who && caption.startsWith(who.name) && !this.isInPicture(op, who);
    return { shot: op.number, place: op.shot!.place(), caption: gone ? '' : caption, tags };
  }

  /** Is at least half of them on screen? */
  private isInPicture(op: Operator, p: Person): boolean {
    const v = this.point.set(p.x, p.y + 1.2 + this.around.lift(p.id), p.z).project(op.camera);
    return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
  }

  private point = new THREE.Vector3();

  private tag(op: Operator, p: Person): NameTag | null {
    const at = p.stall ?? p;
    const v = this.point.set(at.x, at.y + this.around.lift(p.id) + (p.show && this.feed.time < p.show.until ? 3.05 : 2.35), at.z).project(op.camera);
    const x = (v.x + 1) / 2, y = (1 - v.y) / 2;
    if (v.z > 1 || x < 0.01 || x > 0.99 || y < 0.02 || y > 0.99 || !(p.visible || p.stall) || (p.fade && goneAt(p.fade, this.feed.time) > 0.5)) return null;
    return { id: p.id, name: p.name, player: p.player, level: p.level, faith: p.faith, x, y };
  }

  /** Whoever is out of the tomato fight comes after everybody who is still in it, and so does whoever only watches an event. */
  private chooseTags(op: Operator, which: number): number[] {
    const { shot, pose, camera, tagged } = op;
    const subjects = shot!.subjects;
    const near: { p: Person; order: number }[] = [];
    for (const p of this.feed.people) {
      if (!p.visible && !p.stall) continue;
      const main = subjects.includes(p.id), at = p.stall ?? p;
      const d = Math.hypot(at.x - pose.eye.x, at.y - pose.eye.y, at.z - pose.eye.z);
      if (!main && (d > shot!.tagRange || (shot!.kind === 'city' && !p.player))) continue;
      near.push({ p, order: (main ? 0 : p.player ? 1000 : 2000) + (p.pose === 'slump' ? 1500 : 0) + (p.stall ? 500 : 0) + d - (tagged.includes(p.id) ? 6 : 0) });
    }
    near.sort((a, b) => a.order - b.order);
    const boxes: { x: number; y: number; w: number }[] = [];
    const chosen: number[] = [];
    const height = which === MAIN ? 0.056 : 0.15, clearing = this.clearingOf(op), round = near.length ? this.standingNear(pose.eye) : [];
    for (const { p } of near.slice(0, 60)) {
      const at = p.stall ?? p;
      if (chosen.length >= TAG_LIMIT[which]) break;
      if (which === ALT && !subjects.includes(p.id) && subjects.length) continue;
      const t = this.tag(op, p);
      if (!t) continue;
      // Nobody is there to be seen under this name.
      if (fadedBy(clearing, camera, p) > 0.5) continue;
      const w = (which === MAIN ? 1 : 3) * (0.052 + p.name.length * 0.0098) / Math.max(1, camera.aspect / 1.44);
      if (boxes.some((b) => Math.abs(b.y - t.y) < height && Math.abs(b.x - t.x) < (b.w + w) / 2)) continue;
      // From both ends, because each of them only knows what is near.
      if (!subjects.includes(p.id) && !(clearView(round, pose.eye, headOf(p)) && clearView(this.standingNear(at), pose.eye, headOf(p)))) continue;
      boxes.push({ x: t.x, y: t.y, w });
      chosen.push(p.id);
    }
    return chosen;
  }
}

/** What has to be in sight for a name. The stands themselves count as walls, so for people in them it is the air in front of their heads. */
const headOf = ({ x, y, z, stall }: Person) => (stall ? { x: stall.x + Math.sin(stall.yaw) * 3.5, y: stall.y + 2.2, z: stall.z + Math.cos(stall.yaw) * 3.5 } : { x, y: y + 1.7, z });

const isBiome = (id: PlaceId): id is BiomeId => (BIOME_IDS as readonly PlaceId[]).includes(id);

/** Fights with players in them come first, then those with the biggest crowd. */
const worthOf = (b: BrawlStatus) => b.fighters.filter((f) => f.player).length * 40 + b.watching;

/** For a game that hasn't said how it wants to be filmed. */
const TOWN = { eye: byMonument(5, 13, 47), at: byMonument(0, 10, 2), place: 'Town square' };

/** Reads on from their name, once they are wearing what they found. */
const PUT_ON: Record<Slot, string> = {
  hat: 'put it on', top: 'put it on', legs: 'put them on', feet: 'put them on', back: 'put it on', held: 'is keeping it to hand',
};

const sentence = (p: Person) => `${p.name} ${p.doing}`;
