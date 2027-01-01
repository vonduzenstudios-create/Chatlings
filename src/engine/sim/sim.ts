import {
  amountOf, aPack, COMMANDS, FAITH_IDS, FAITHS, GOODS, GOODS_IDS, item, ITEMS, LANDS, levelAt, material, MATERIALS, MAX_LEVEL, MAX_SKILL, MEDALS, MOB_LOOKS, MOBS, noGear, PACE, PLACE_NAMES, PRIORITY, SKILLS, TEACHES, toolBoost, WORK_PACE, xpAt, XP_PER_MINUTE, xpForNext,
  type Activity, type Appearance, type ChatInput, type CommandName, type GameEvent, type CharacterProfile, type EquipResult, type FaithId, type EventResults, type RestyleResult, type Item, type ItemId, type MaterialId, type PersonRef, type PlaceId, type Skill, type Slot, type Temperament, type Vec3, FIGHT_STYLES, fightStyleOf, type TickerLine,
  type SkilledEvent,
} from '../../shared';
import { DYED_HAIR_COLORS, HAIR_COLORS, HEADS, LOOKS, SHIRT_COLORS, SKIN_COLORS, TROUSER_COLORS, withFeatures } from '../../models/people/looks';
import { Arena } from '../arena/battle';
import { groundsAt } from '../arena/venues';
import { Brawls } from '../brawl/brawls';
import { onRoad } from '../brawl/ground';
import { canBattle } from '../brawl/mobBattle';
import { rowOver } from '../brawl/reactions';
import { Fair } from '../fair/fair';
import { Skatepark } from '../skate/park';
import { RIDE_IDS, RIDES, waitFor, type RideId } from '../fair/rides';
import { paceOf, RunningTrack, strideOf } from '../run/running';
import { BULL_LANE } from '../games/bulls/herd';
import { LAP, trackAt, VERGE } from '../run/track';
import { LEVEL_CROSSINGS } from './crossings';
import { Scrapyard } from '../sneak/sneaking';
import { YARD } from '../sneak/yard';
import { newMob } from '../taming/mobs';
import { callBack, gradeOf, lessonsWith, summonForWork } from '../taming/summons';
import { Wilds } from '../taming/taming';
import { CANYON } from '../canyon/land';
import { groundHeight } from './land';
import { bridgeAt } from '../bridges/plan';
import { onLaughIsland } from '../wilds/land';
import { Clinic } from '../heal/clinic';
import { clinicAt, CLINICS, midSentence, nearestClinic } from '../heal/clinics';
import { Afterlife } from '../heal/fallen';
import { Games } from '../games/runner';
import { inTown } from '../arena/fighter';
import { roundTheMonument } from './monument';
import { isAboard, isAway, isTester, livesOut, type Character, type Find, type Social } from './character';
import type { Exit, GameResult } from '../games/game';
import { said, SILENT } from './chatter';
import { aboutWeather, dayTimeAt, findAge, seasonAt, weatherKindAt, type Season, type WeatherKind } from './climate';
import { aDish, Kitchen } from './cooking';
import { Crowd } from './crowd';
import { EVENTS, Schedule, type Contest, type EventDef, type OpenEvent, type ArenaEvent, type GameEventDef } from './events';
import { Lanes, rounded } from './lanes';
import { article, gearAfter, oneOf, rollLoot, wearIfBetter } from './loot';
import { HULLS } from '../../models/ships/hulls';
import { RESIDENT_NAMES } from './names';
import { GET_UP_OVER, HOMELESS_ONE_IN, HOUSE_AFTER, isBedtime, NIGHT_OWLS, STAYS_UP_FOR, TO_BED_AT_ONCE, TURN_IN_OVER } from './night';
import { bracketAt, bracketRows, bracketsFor, ordinal, prizeItem, teamBrackets, type Bracket } from './prizes';
import { Packs } from './packs';
import { Sea } from '../sea/sea';
import type { Scene } from '../sea/sea';
import type { Look } from '../explore/expedition';
import { BOARDING_HOUSE, plotAt } from './plots';
import { FEAST_HELPS, LIBRARY_HELPS, Projects, type Plan } from './projects';
import { between, makeRng, pick, pickWeighted, type Rng } from './rng';
import { keyOf, pack, unpack, type SavedCharacter, type SavedTown } from './save';
import { dig, type Diggings } from './mining';
import { goodDay, knack, minutesForNext, residentXp } from './skills';
import { ON_RAY, ON_TRAIN, Riders } from './riders';
import { Forge } from './smithing';
import { BRIDGE } from './sites';
import { squeezeIn, Standing, type Place } from './standing';
import { Stands } from './stands';
import { Ticker, type NewLine } from './ticker';
import { settlementOfDoor } from './country';
import { countryName } from './landscapes';
import { villages } from './places/settlements';
import { RAIL } from './rail';
import { trainNear, type RailStop } from './transit';
import type { RayStop } from '../wilds/nests';
import { turnTo } from './turn';
import { CREAKS, levelFor, logOf, strength, TOPPLES, woodAt, Woodland, WOODS, type FallenTree, type WoodId } from './woodland';
import { FOUNTAIN, inSquare, theWorld, PLATFORM, RAIL_Z, type Spot, type PathNode, type World } from './world';

/** Something worth pointing a camera at. */
export interface Moment {
  kind: 'birth' | 'catch' | 'strike' | 'dish' | 'loot' | 'chat' | 'argue' | 'level' | 'winner' | 'timber' | 'sneak' | 'tame' | 'deliver' | 'ship' | 'run' | 'rescue' | 'forge' | 'built' | 'ride' | 'skate' | 'revive' | 'explore' | 'pray';
  score: number;
  subjects: number[];
  caption: string;
  place: string;
  /** What was found, for loot. */
  item?: ItemId;
  /** Someone showing off what came with a medal. That belongs on the main camera. */
  medal?: boolean;
  /** Shown large while the camera is on it. */
  title?: { text: string; note: string };
  /** The ship it is about, and what there is to see of it. */
  ship?: { id: number; what: Scene };
  /** The region of a new continent that somebody has just reached. */
  look?: Look;
  /** What the town has just finished, and which floor of the sky tower if it was one. */
  built?: { id: Plan['id']; floor: number };
  /** The number of the clinic where people come back after an event. */
  clinic?: number;
  /** The tree that is about to come down, and the game time that it starts to topple. */
  tree?: { id: number; at: number };
}

const CHEERS = new Set<Moment['kind']>(['catch', 'strike', 'dish', 'forge', 'level', 'winner']);

/** Somebody, or somewhere, that the main camera has to stay with. */
export type Watch = { person: number } | { place: PlaceId };

/** Nobody sets out for Last Laugh Island when there is a battle on it sooner than this. */
const ISLE_TRIP = 420;
export const AWAKE_FOR = 30 * 60;
/** Metres per second that people step aside, at most. */
const SIDESTEP = 1.3;
const REST_FOR = 90;
/** After a prayer, before they get going again. */
const GLAD_FOR = 3.5;
/** How long someone holds up what they found. */
export const SHOW_FOR = 10;
/** And then how long they stand there wearing it. */
export const ADMIRE_FOR = 2.6;
const STEP_TAKES = 0.45;
/** A winner has their moment first, and shows off the prize when the cameras are done with that. */
const PRIZE_WAITS = 11;
/** Then silver and bronze, each while the one before is putting theirs on, so that the camera goes straight on to them. */
const NEXT_MEDAL = SHOW_FOR + ADMIRE_FOR - 0.5;
/** The champion of an arena is on the way home by balloon for this long. */
const CHAMPION_LANDS = 8;
/** The cameras look at everybody who died in an event as they come back, and are ready for the medals after this long. */
const BACK_AT_CLINIC = 6;
/** The champion of the arena may get a Legendary. */
const LEGENDARY_CHANCE = 0.3;
/** How long the screen says who won what. */
const RESULTS_FOR = 45;
const RESTED_FOR = 15 * 60;
const MAX_STEP = 0.1;
/** From a seat to where someone stands up in front of it. */
const STEP_OFF = 0.85;
const MEET_DISTANCE = 2.4;
/** People busy side by side talk over a wider gap, but far less often. */
const BESIDE_DISTANCE = 3.2;
const BESIDE_CHANCE = 0.05;

/** How often a master of Stealth is gone before a row turns into a fight. */
const SLIPS_AWAY = 0.25;
/** How often two people who both own mobs let those settle a row, if neither is much of a tamer or a fighter. */
const MOB_BATTLES = 0.75;

/** So many residents live in the city. Those after them live in the small towns and on farms. */
const CITY_FOLK = 90;
/** Where players can move to outside the city: small towns with a railway station. How many of them do, and how many share a house at most. */
const COMMUTER_TOWNS = ['Saltmere', 'Barleywick'], MOVES_OUT = 0.2, SHARE_A_HOUSE = 3;
/** What residents of the small towns do. Everything else needs a place in the city or in the wild. */
const AT_HOME_OUT_THERE: ReadonlySet<Activity> = new Set(['work', 'hangout', 'home']);

/** Of those without a home, this many take a bed once there is a guest house. The others like it by the fire. */
const TAKES_A_BED = 0.7;
/** How often anglers go to the island once there is a bridge, and what they get for the longer walk. */
const TO_ISLAND = 0.35, ISLAND_WEIGHT = 1.3, ISLAND_LOOT = 1.4;

const DIARY_LENGTH = 40;
/** How strong a bond has to be, from -5 to 6. */
const FRIENDS_AT = 3;
const RIVALS_AT = -2;

/** How much more somebody with 1000 in Hauling is paid for work at the market and the station. They are a third quicker as well. */
const BETTER_PAID = 0.3;
/** The heaviest of each, in pounds. */
const FISH = ([['perch', 3], ['trout', 7], ['eel', 9], ['cod', 16], ['pike', 24], ['halibut', 60]] as const)
  .map(([name, max]) => ({ name, max, level: MATERIALS[name].level }));

interface PayOut {
  joined?: number;
  placed?: number;
  /** Reads on from the winner's name. */
  won?: string;
  title?: Moment['title'];
  caption?: string;
  ranks?: { place: number; joint: boolean }[];
}


export class Sim {
  time = 0;
  /** When the town first opened, on this clock. Earlier runs of the town put it before 0. */
  private opened = 0;
  /** Seconds that the calendar is ahead of the town's real age, after `visit`. Never saved. */
  private ahead = 0;
  /** What the admin page wants on the main camera. */
  watch: Watch | null = null;
  /** The front doors of residents out in the country: a few in every small town, then one in each hamlet, and then the farms. */
  private settlers = ([3, 2, 1] as const).flatMap((size) => villages().filter((v) => v.size === size && !COMMUTER_TOWNS.includes(v.name ?? '')).flatMap((v) => v.houses.slice(0, size === 3 ? 4 : 1).map((h) => h.door)));
  season: Season;
  weather: WeatherKind;
  readonly world: World;
  readonly characters: Character[] = [];
  readonly byUser = new Map<string, Character>();
  readonly ticker = new Ticker();
  readonly schedule = new Schedule((time) => seasonAt(Math.max(0, time - this.opened)));
  readonly arena: Arena;
  readonly brawls: Brawls;
  readonly kitchen: Kitchen;
  readonly forge: Forge;
  readonly woodland: Woodland;
  readonly games: Games;
  readonly scrapyard: Scrapyard;
  readonly wilds: Wilds;
  readonly packs: Packs;
  readonly sea: Sea;
  readonly runningTrack: RunningTrack;
  readonly fair: Fair;
  readonly skatepark: Skatepark;
  readonly clinic: Clinic;
  /** Those who died in an event, on their way back. */
  readonly afterlife: Afterlife;
  readonly projects: Projects;
  /** Players who are away from chat, watching an event. */
  readonly stands = new Stands(this.characters);
  private diggings: Diggings;
  /** Who won what in the latest event. The arena fills it from the bottom up, and `at` is when it was complete. */
  private outcome: EventResults & { at: number } = { event: '', medals: [], brackets: [], at: -Infinity };
  private listeners: ((e: GameEvent) => void)[] = [];
  /** New moments since the camera director last collected them. */
  private moments: Moment[] = [];
  /** How each character feels about the others they have met, by id. */
  private bonds: Map<number, number>[] = [];
  private standing: Standing;
  private lanes: Lanes;
  private crowd: Crowd;
  private riders: Riders;
  private meetTimer = 0;
  /** Whether it is the time of day to be in bed. */
  private night = false;
  /** How many more may set off for bed in this step. */
  private bedsLeft = 0;
  private r: Rng;

  constructor(opts: { seed?: number; residents?: number; world?: World } = {}) {
    this.r = makeRng(opts.seed ?? 1);
    this.world = opts.world ?? theWorld();
    this.season = seasonAt(0);
    this.weather = weatherKindAt(0);
    this.woodland = new Woodland(this.world.trees, this.world.spots.forest.filter((s) => s.tree === undefined));
    const sim = this;
    this.arena = new Arena({
      get time() { return sim.time; },
      characters: this.characters,
      random: this.r,
      skill: (c, s) => this.skill(c, s),
      gain: (c, s, minutes) => this.gain(c, s, minutes),
      freeUp: (c) => { this.games.release(c); this.freeUp(c); },
      settle: (c) => this.place(c),
      offIsland: (c) => this.battleOnIsland && this.offIsland(c),
      revive: (dead) => this.revive(dead, CHAMPION_LANDS),
      meet: (i) => roundTheMonument(i, { world: this.world, ground, nodeBy: (x, z) => this.nodeBy(x, z) }),
      wayTo: (c, node) => this.wayTo(c, node),
      send: (c, node, way, hurry) => this.send(c, node, way, hurry),
      stride: (c, dt) => this.stride(c, dt),
      resume: (c) => this.resumeLife(c),
      announce: (event, text, kind) => this.announce(event, text, { kind, during: event }),
      emit: (priority, kind, who, text, extra) => this.emit(priority, kind, who, text, extra),
      moment: (m) => this.moment(m),
      award: (c, place, entered, event) => this.award(c, place, bracketsFor(entered), event, LEGENDARY_CHANCE),
      arm: (like) => this.forge.arm(like),
      // Whoever made it hears about it, even if they weren't watching.
      wonWith: (c, { item, maker }, event) => { const smith = maker && this.byKey(maker.key); if (smith && smith !== c) this.note(smith, `made the ${ITEMS[item].name} that ${c.name} won the ${event} with`); },
    });
    this.brawls = new Brawls({
      get time() { return sim.time; },
      characters: this.characters,
      random: this.r,
      skill: (c, s) => this.skill(c, s),
      gain: (c, s, minutes) => this.gain(c, s, minutes),
      bond: (a, b) => this.bond(a, b),
      isIdle: (c) => this.isFree(c) && !this.isTakingPart(c),
      sour: (w, l) => {
        this.warmTo(w, l, -1);
        this.drift(w, 'kind', -2);
        this.drift(w, 'bold', 2);
      },
      settleScore: (w, l) => {
        this.warmTo(w, l, 1);
        this.drift(w, 'kind', 1);
      },
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      note: (c, text) => this.note(c, text),
      settle: (c) => this.place(c),
    }, this.world);
    this.kitchen = new Kitchen({
      get time() { return sim.time; },
      characters: this.characters,
      random: this.r,
      skill: (c, s) => this.skill(c, s),
      spend: (c, id) => this.spend(c, id),
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      note: (c, text) => this.note(c, text, true),
      show: (c, score, caption) => this.moment({ kind: 'dish', score, subjects: [c.id], caption, place: this.placeOf(c) }),
    });
    this.forge = new Forge({
      get time() { return sim.time; },
      find: (key) => this.byKey(key),
      random: this.r,
      skill: (c, s) => this.skill(c, s),
      spend: (c, id, n) => this.spend(c, id, n),
      keep: (c, id, story) => this.reward(c, item(id), story),
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      note: (c, text) => this.note(c, text, true),
      show: (c, score, caption) => this.moment({ kind: 'forge', score, subjects: [c.id], caption, place: this.placeOf(c) }),
    });
    this.scrapyard = new Scrapyard({
      get time() { return sim.time; },
      random: this.r,
      skill: (c, s) => this.skill(c, s),
      gain: (c, s, minutes) => this.gain(c, s, minutes),
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      moment: (c, caption, score) => this.moment({ kind: 'sneak', score: score + (c.userId ? 6 : 0), subjects: [c.id], caption, place: PLACE_NAMES.scrapyard }),
      find: (c, item) => this.find(c, item, 'in the scrapyard'),
    }, YARD);
    this.wilds = new Wilds({
      get time() { return sim.time; },
      get night() { return sim.night; },
      get isle() { return sim.isleOpen; },
      glades: this.world.glades,
      trip: (c, glade) => this.wayTo(c, glade.node!),
      hasRoom: (glade) => this.standing.hasRoom(glade.biome, (s) => s.glade === glade.id),
      crowd: (biome) => this.standing.total(biome),
      skill: (c, s) => this.skill(c, s),
      gain: (c, s, minutes) => this.gain(c, s, minutes),
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      say: (who, text) => this.ticker.push({ priority: PRIORITY.big, names: [who], text }, this.time),
      moment: (c, caption, score, title) => this.moment({ kind: 'tame', score, subjects: [c.id], caption, title, place: this.placeOf(c) }),
      find: (c, item) => this.find(c, item, `under a bush in ${c.taming?.glade.where ?? 'the wild'}`),
    }, opts.seed ?? 1);
    this.packs = new Packs({
      get time() { return sim.time; },
      random: this.r,
      skill: (c, s) => this.skill(c, s),
      gain: (c, s, minutes) => this.gain(c, s, minutes),
      earn: (c, xp) => this.earn(c, xp),
      spend: (c, id, n) => this.spend(c, id, n),
      find: (c, item, where) => this.find(c, item, where),
      emit: (priority, kind, who, text, extra) => this.emit(priority, kind, who, text, extra),
      moment: (m) => this.moment(m),
      place: (c) => this.placeOf(c),
    });
    this.fair = new Fair({
      get time() { return sim.time; }, random: this.r,
      line: (ride) => this.world.extra[`${ride} line`],
      isFree: (c) => this.isFree(c),
      earn: (c, minutes) => this.earn(c, minutes * this.keenness(c) * XP_PER_MINUTE),
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      moment: (who, caption, score) => this.moment({ kind: 'ride', score, subjects: who.map((c) => c.id), caption, place: PLACE_NAMES.park }),
      find: (c, thing) => this.find(c, thing, 'at the prize stall'),
      seated: (c) => { if (c.spot) this.standing.release(c.spot); c.spot = null; },
      done: (c) => this.leavePark(c),
    });
    this.skatepark = new Skatepark({
      get time() { return sim.time; }, random: this.r,
      // Everybody is out by the time that it begins.
      get closed() { return sim.games.rules?.id === 'skate' && (sim.games.stage !== 'gathering' || (sim.schedule.open?.start ?? 0) - sim.time < 26); },
      isFree: (c) => this.isFree(c),
      earn: (c, minutes) => this.earn(c, minutes * this.keenness(c) * XP_PER_MINUTE),
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      moment: (who, caption, score) => this.moment({ kind: 'skate', score, subjects: who.map((c) => c.id), caption, place: PLACE_NAMES.deepend }),
      find: (c, thing) => this.find(c, thing, 'at the bottom of the foam'),
      gone: (c) => { if (c.spot) this.standing.release(c.spot); c.spot = null; },
      done: (c) => this.leavePark(c),
    });
    this.runningTrack = new RunningTrack({
      get time() { return sim.time; },
      characters: this.characters,
      random: this.r,
      skill: (c, s) => this.skill(c, s),
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      moment: (c, caption, score, title) => this.moment({ kind: 'run', score: score + (c.userId ? 6 : 0), subjects: [c.id], caption, title, place: PLACE_NAMES.track }),
      find: (c, item) => this.find(c, item, 'beside the running track'),
    });
    this.projects = new Projects({
      get time() { return sim.time; },
      characters: this.characters,
      random: this.r,
      building: (c) => this.skill(c, 'Building'),
      spend: (c, id) => this.spend(c, id),
      earn: (c, xp) => this.earn(c, xp),
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      announce: (name, text) => this.announce(name, text),
      note: (c, text) => this.note(c, text),
      reward: (c, what) => { const item = rollLoot(this.r, 15); this.reward(c, item, `won ${oneOf(item, item.grade)} ${what}`); },
      isBusy: () => this.schedule.open !== null,
      show: (plan, builders, title) => this.celebrate(plan, builders, title),
    });
    const { ground } = this.brawls;
    this.standing = new Standing(this.world, ground);
    this.lanes = new Lanes(this.world.nodes, ground);
    this.crowd = new Crowd(this.characters, ground);
    this.riders = new Riders(this.world, this.r);
    this.sea = new Sea({
      get time() { return sim.time; },
      random: this.r,
      characters: this.characters,
      packs: this.packs,
      get awake() { return sim.characters.reduce((n, c) => n + Number(!c.asleep), 0); },
      skill: (c, s) => this.skill(c, s),
      gain: (c, s, minutes) => this.gain(c, s, minutes),
      earn: (c, xp) => this.earn(c, xp),
      spend: (c, id, n) => this.spend(c, id, n),
      find: (c, item, where) => this.find(c, item, where),
      emit: (priority, kind, who, text, extra) => this.emit(priority, kind, who, text, extra),
      announce: (name, text, priority) => {
        this.ticker.push({ priority, names: [name], text }, this.time);
        this.tell({ at: this.time, kind: 'ship', who: [], text: `${name} ${text}`, place: '', priority });
      },
      note: (c, text) => this.note(c, text),
      moment: (m) => this.moment(m),
      freeUp: (c) => { this.freeUp(c); this.release(c); },
      put: (c, x, y, z, heading) => {
        this.put(c, x, y, z, heading);
        // If an event has them next, this is where they come back to.
        [c.baseX, c.baseY, c.baseZ, c.offX, c.offZ] = [x, y, z, 0, 0];
        this.findFeet(c);
      },
      resume: (c) => this.resumeLife(c),
      volunteer: (near, activity) => this.volunteer(near, activity),
      befriend: (a, b) => this.warmTo(a, b, 1),
    });
    this.games = new Games({
      get time() { return sim.time; },
      characters: this.characters,
      random: this.r,
      world: this.world,
      ground,
      get watchtower() { return sim.projects.has('watchtower'); },
      skill: (c, s) => this.skill(c, s),
      gain: (c, s, minutes) => this.gain(c, s, minutes),
      tell: (priority, who, text, more) => this.emit(priority, 'game', who, text, more),
      send: (p, node, way, hurry = 1, exit) => this.send(p.c, node, way, hurry, exit),
      stride: (p, dt) => {
        const there = this.stride(p.c, dt);
        p.speed = p.c.moving ? p.c.walkSpeed * p.c.pace * p.c.hurry : 0;
        return there;
      },
      wayTo: (c, node) => this.wayTo(c, node),
      put: (p, x, y, z, heading) => this.put(p.c, x, y, z, heading),
      nodeBy: (x, z) => this.nodeBy(x, z),
      freeUp: (c) => this.freeUp(c),
      resume: (c) => this.resumeLife(c),
      revive: (dead) => this.revive(dead),
      announce: (event, text, start) => this.announce(event, text, { kind: start ? 'event-start' : undefined, during: event }),
      finish: (def, result) => this.finishGame(def, result),
    });
    this.clinic = new Clinic({
      get time() { return sim.time; },
      characters: this.characters,
      random: this.r,
      skill: (c, s) => this.skill(c, s),
      gain: (c, s, minutes) => this.gain(c, s, minutes),
      isFree: (c) => this.isFree(c) && !c.abed,
      isOpen: (x, z) => ground.at(x, z) !== null,
      nodeBy: (x, z) => this.nodeBy(x, z),
      wayTo: (c, node) => this.wayTo(c, node),
      send: (c, node, way, hurry) => this.send(c, node, way, hurry),
      stride: (c, dt) => this.stride(c, dt),
      put: (c, x, y, z, heading) => this.put(c, x, y, z, heading),
      resume: (c) => this.resumeLife(c),
      emit: (priority, kind, who, text) => this.emit(priority, kind, who, text),
      note: (c, text) => this.note(c, text),
      moment: (who, caption, score) => this.moment({ kind: 'rescue', score, subjects: who.map((c) => c.id), caption, place: this.placeOf(who[0]) }),
      find: (c, item, where) => this.find(c, item, where),
    }, this.brawls, this.world.extra['clinic beds'] ?? []);
    this.afterlife = new Afterlife({
      get time() { return sim.time; },
      random: this.r,
      clinics: CLINICS,
      homeOf: (c) => this.world.nodes[c.home],
      floor: (x, z) => this.floorByClinic(x, z),
      roomAt: (x, z, enough) => this.crowd.roomAt(x, z, enough),
      put: (c, { x, y, z }, heading) => this.put(c, x, y, z, heading),
      resume: (c) => this.resumeLife(c),
      began: (all, at) => {
        // The camera goes to the one where most of them are.
        const clinic = at.indexOf(Math.max(...at)), used = at.filter((n) => n).length;
        const back = `back at ${used > 1 ? `${used} clinics` : midSentence(CLINICS[clinic].name)}, good as new`;
        this.thank(all, `${all.length > 1 ? 'are' : 'is'} ${back}`);
        this.moment({ kind: 'revive', score: 90, subjects: [], caption: all.length > 1 ? `${all.length.toLocaleString('en')} people are ${back}` : `${all[0].name} is ${back}`, place: CLINICS[clinic].name, clinic });
      },
    });
    this.diggings = {
      get time() { return sim.time; },
      random: this.r,
      skill: (c) => this.skill(c, 'Mining'),
      pace: (c) => 1 + toolBoost(c.tools.pick),
      gather: (c, id, n) => this.gather(c, id, n),
      keep: (c, id, n) => this.keep(c, id, n),
      find: (c, item, where) => this.find(c, item, where),
      emit: (priority, kind, who, text, extra) => this.emit(priority, kind, who, text, extra),
      moment: (m) => this.moment(m),
      place: (c) => this.placeOf(c),
    };
    for (let i = 0; i < (opts.residents ?? 50); i++) this.addResident(RESIDENT_NAMES[i % RESIDENT_NAMES.length] + (i >= RESIDENT_NAMES.length ? ` ${1 + Math.floor(i / RESIDENT_NAMES.length)}` : ''));
    this.settleOldScores();
    const smiths = [...this.characters].sort((a, b) => this.skill(b, 'Smithing') - this.skill(a, 'Smithing')).slice(0, 12);
    this.forge.stockUp(makeRng((opts.seed ?? 1) + 77), smiths);
  }

  // --- Chat ---------------------------------------------------------------

  /** What one viewer said. Any message wakes a character; commands also give them something to do. */
  hear(m: ChatInput): Character | null {
    let c = this.byUser.get(m.userId);
    if (!c) {
      if (m.command !== 'birth') return null;
      c = this.birth(m.userId, m.name);
    }
    c.name = m.name;
    c.color = m.color;
    c.awakeUntil = this.time + AWAKE_FOR;
    c.chat = said(c.chat, this.time);
    if (c.asleep) {
      c.asleep = false;
      this.stands.leave(c);
      if (c.activity === 'home') this.choose(c);
    }
    if (m.command === 'home' && this.night) {
      // Somebody who is sent home at night stays there until the morning.
      if (!c.abed && this.hasBed(c)) this.goToBed(c, false);
      if (c.abed) return c;
    } else if (c.abed) this.getUp(c);
    if (m.command) this.obey(c, m.command, m.faith);
    return c;
  }

  private obey(c: Character, command: CommandName, faith?: FaithId | null) {
    if (command === 'pray') c.calling = faith ?? c.faith ?? this.nearestFaith(c);
    // While the big shred takes entries, that is what somebody means who wants to skate.
    const event = eventOf(command === 'skate' && this.schedule.open?.def.id === 'skate' ? 'shred' : command);
    if (event && event.kind === 'arena') this.arena.enter(c, event.id);
    else if (event) this.games.enter(c, event.id);
    const { activity } = COMMANDS[command];
    if (activity && !event) this.assign(c, activity, true);
  }

  /** Finds a resident for a ship that is short of hands: somebody with nothing better to do, who can be there within so many seconds. */
  private volunteer(within: number, activity: 'sail' | 'explore'): boolean {
    const harbour = this.world.spots.harbour[0];
    const free = this.characters.filter((c) => !c.userId && !livesOut(c) && this.isFree(c) && !c.ordered && !c.abed && c.y < 2 && ['hangout', 'fish', 'work', 'train', 'ship'].includes(c.activity) && !this.isTakingPart(c)
      && Math.hypot(c.x - harbour.x, c.z - harbour.z) * 1.15 < within * c.walkSpeed);
    if (!free.length) return false;
    this.assign(pick(this.r, free), activity, false);
    return true;
  }

  private birth(userId: string, name: string): Character {
    const c = this.makeCharacter(name, userId);
    const place = this.roomyPlace();
    this.standing.claim((c.spot = place));
    this.putAt(c, place.x, 0.1, place.z, place.node);
    c.heading = 0;
    c.activity = 'hangout';
    c.phase = 'doing';
    c.doingUntil = this.time + 12;
    this.emit(PRIORITY.big, 'born', [c], 'was born in the town square', { group: 'born', plural: 'were born in the town square' });
    this.moment({ kind: 'birth', score: 90, subjects: [c.id], caption: `${name} has just been born`, place: PLACE_NAMES.square });
    return c;
  }

  /**
   * Somewhere to stand in the square with nobody in the way of a newborn's big moment.
   * Looks only at the square's own spots and the latest arrivals, so a rush of births stays quick.
   */
  private roomyPlace(): Spot {
    const free = this.standing.free('square', 40).filter((s) => !s.sit);
    const open = free.length ? free : this.world.spots.square.filter((s) => !s.sit);
    const others: { x: number; z: number }[] = [...this.world.spots.square.filter((s) => s.sit || this.standing.on(s)), ...this.characters.slice(-20).filter((c) => !c.inside)];
    const room = (s: Spot) => Math.min(6, ...others.map((c) => Math.hypot(c.x - s.x, c.z - s.z)));
    const few = Array.from({ length: 8 }, () => pick(this.r, open));
    return few.reduce((a, b) => (room(b) > room(a) ? b : a));
  }

  // --- Time ---------------------------------------------------------------

  tick(dt: number) {
    for (let left = dt; left > 1e-9; left -= MAX_STEP) this.step(Math.min(MAX_STEP, left));
  }

  private step(dt: number) {
    this.time += dt;
    this.mindTheHour();
    this.runSchedule();
    this.stands.step(this.schedule.open, this.time);
    this.lookOutside();
    if (this.arena.step(dt) || this.games.step(dt)) this.schedule.open!.end = this.time;
    this.brawls.step(dt);
    for (const t of this.woodland.update(this.time)) this.shareOut(t);
    this.scrapyard.step(dt);
    this.sea.step(dt);
    this.wilds.step(dt);
    this.runningTrack.closed = (this.games.rules?.id === 'race' || this.games.rules?.id === 'triathlon') && this.games.stage !== 'gathering';
    this.runningTrack.step(dt);
    this.fair.step(dt);
    this.skatepark.step(dt);
    this.clinic.step(dt);
    this.afterlife.step();
    this.projects.step();
    this.crowd.sort(this.time);
    for (const c of this.characters) {
      if (c.summon && this.time >= c.summon.until) c.summon = null;
      if (!isAway(c) && !c.brawl && !c.care && !isAboard(c)) this.live(c, dt);
    }
    this.meetTimer -= dt;
    if (this.meetTimer <= 0) {
      this.meetTimer = 0.5;
      this.meetings();
    }
  }

  private live(c: Character, dt: number) {
    if (c.show) return this.showOff(c, dt);
    if (c.userId && !c.asleep && this.time > c.awakeUntil) {
      c.asleep = true;
      this.assign(c, 'home', false);
      c.resume = null;
    }
    if (c.userId && c.homeless && this.time - c.bornAt > HOUSE_AFTER) {
      c.homeless = false;
      const out = this.countryHouse();
      if (out) c.home = out.door;
      this.emit(PRIORITY.milestone, 'home', [c], out ? `moved into a house in ${out.town}` : 'moved into a house', out ? {} : { group: 'home', plural: 'moved into houses' });
    }
    if (c.social) {
      if (this.time < c.social.until) { c.moving = false; return; }
      this.endSocial(c);
      // It came to blows.
      if (c.brawl) return;
    }
    if (c.abed && !this.night && this.time >= c.turnAt) this.getUp(c);
    if (this.wantsBed(c)) {
      this.bedsLeft--;
      if (this.hasBed(c)) this.goToBed(c);
      else c.turnAt = Infinity;
    }
    if (c.finds.length && this.mayShow(c)) return this.startShow(c);
    if (c.phase === 'going') this.walk(c, dt);
    else this.act(c, dt);
  }

  /** Now and then a player gets a house in a small town, as long as there is one with room, and a train to it. */
  private countryHouse(): { door: number; town: string } | null {
    if (this.r() >= MOVES_OUT) return null;
    const taken = new Map<number, number>();
    for (const c of this.characters) if (c.userId && !c.homeless) taken.set(c.home, (taken.get(c.home) ?? 0) + 1);
    const free = villages().filter((v) => COMMUTER_TOWNS.includes(v.name ?? '')).flatMap((v) => v.houses.map(({ door }) => ({ door, town: v.name! }))).filter(({ door }) => (taken.get(door) ?? 0) < SHARE_A_HOUSE);
    return free.length ? pick(this.r, free) : null;
  }

  // --- Nights -------------------------------------------------------------

  /** At dusk everyone decides when to go to bed, and at dawn when to get up. */
  private mindTheHour() {
    this.bedsLeft = TO_BED_AT_ONCE;
    const night = isBedtime(dayTimeAt(this.age));
    if (night === this.night) return;
    this.night = night;
    for (const c of this.characters) {
      if (night) c.turnAt = this.r() < NIGHT_OWLS ? Infinity : this.time + between(this.r, 0, TURN_IN_OVER);
      else if (c.abed) c.turnAt = this.time + between(this.r, 0, GET_UP_OVER);
    }
  }

  private wantsBed(c: Character): boolean {
    if (!this.night || this.time < c.turnAt || c.abed || c.asleep || this.bedsLeft <= 0 || this.isOccupied(c)) return false;
    // First finish at the bank or their meal, and whatever event they are here for.
    if (isErrand(c.activity) || c.activity === activityOf(this.schedule.open)) return false;
    // Nor does anybody turn back half-way with a pack on.
    if (this.packs.carries(c)) return false;
    // Whoever was sent to the magic creatures gets there first and has their time with them. It would be a long way home and out again.
    if (c.activity === 'tame' && c.ordered && (!c.taming || this.time < c.doingUntil)) return false;
    const lastHeard = c.awakeUntil - AWAKE_FOR;
    return !c.userId || this.time - lastHeard > STAYS_UP_FOR;
  }

  /** On a train that has left, or is about to. */
  private onTheirWay({ ride }: Character) { return !!ride && ride.phase !== 'wait'; }

  /** The mine puts people up for the night, because home is a train ride away: whoever works there, or is still up there. */
  private sleepsAtMine(c: Character) { return c.activity === 'mine' || (!this.onTheirWay(c) && c.lastNode >= 0 && Math.hypot(this.world.nodes[c.lastNode].x - BOARDING_HOUSE.x, this.world.nodes[c.lastNode].z - BOARDING_HOUSE.z) < 160); }

  /** Has no home, but the town has built a guest house. */
  private isGuest(c: Character) { return c.homeless && c.habit < TAKES_A_BED && this.projects.has('guesthouse'); }

  private hasBed(c: Character) { return !c.homeless || this.sleepsAtMine(c) || this.isGuest(c) || this.freeAtCamp(false).length > 0; }

  /** A player's order waits until the morning, unless it was the player who sent them to bed. */
  private goToBed(c: Character, keepOrder = true) {
    const order = keepOrder && c.ordered && c.activity !== 'home' ? c.activity : null;
    // Whoever is resting by the fire may be on a seat, and has to lie down.
    if (c.homeless) this.release(c);
    this.assign(c, 'home', false, true, this.sleepsAtMine(c) ? this.world.boardingHouse : null);
    c.resume = order;
  }

  private getUp(c: Character) {
    if (c.resume) this.assign(c, c.resume, true);
    else this.choose(c);
  }

  private freeAtCamp(sit: boolean) { return this.standing.free('camp', Infinity).filter((s) => !!s.sit === sit); }

  // --- Deciding -----------------------------------------------------------

  /** What a character does when nobody has told them anything. Temperament leans, luck decides. */
  private choose(c: Character) {
    const t = c.temperament;
    const lean = (v: number) => 1 + v / 130;
    c.calling = null;
    if (livesOut(c)) {
      // Out in the country there is always something to do, and never far from home.
      const free = this.standing.free('village', Infinity).filter((s) => s.village === settlementOfDoor(c.home)), some = (work: boolean, w: number) => (free.some((s) => !!s.chore === work) ? w : 0);
      return this.assign(c, pickWeighted(this.r, ([['work', some(true, 1.3 * lean(-t.sociable))], ['hangout', some(false, lean(t.sociable))], ['home', 0.35]] as const).map(([a, w]) => [a, w * (this.night ? AT_NIGHT[a] : 1)] as const)), false);
    }
    const open = activityOf(this.schedule.open);
    const weight = (a: Activity, w: number) => [a, w * (open === a ? 4 : 1) * (this.night ? AT_NIGHT[a] : 1)] as const;
    this.assign(c, pickWeighted(this.r, [
      weight('fish', 1.1 * lean(t.patient)),
      weight('train', 0.8 * lean(t.bold)),
      // Seldom, because the trip is long and so is the shift. A few are always up there.
      weight('mine', 0.3 * lean(t.bold) * lean(-t.sociable)),
      weight('work', 0.9 * lean(-t.sociable)),
      weight('chop', 0.9 * lean((t.bold - t.sociable) / 2)),
      weight('sneak', 0.6 * lean(-t.kind)),
      weight('tame', 0.7 * lean(t.kind)),
      weight('run', 0.7 * lean((t.bold + t.patient) / 2)),
      weight('hangout', 1.5 * lean(t.sociable)),
      // Residents go by themselves. Whether to risk carrying coins is up to each player.
      weight('bank', c.userId ? 0 : Math.min(1, c.coins / 150)),
      weight('cook', 0.7 * lean(t.kind)),
      weight('heal', 0.7 * lean(t.kind)),
      weight('eat', this.time < c.fedUntil ? 0 : 0.5),
      // Whoever left a pack at the trade post likes to be rid of it.
      weight('pack', (c.pack ? 2 : 0.6) * lean(t.patient)),
      // For the bold, and for whoever has a pack that is worth the trip.
      weight('sail', 0.3 * lean(t.bold)),
      weight('ship', 0.7 * lean(t.patient)),
      weight('smith', 0.6 * lean((t.bold + t.patient) / 2)),
      weight('shop', c.userId ? 0 : Math.min(0.3, (c.coins + c.banked) / 1500)),
      // Somebody always keeps the work going, and more of them with something to bring.
      weight('build', this.projects.isComplete ? 0 : (hasSupplies(c) ? 1.1 : 0.4) * lean(t.kind)),
      // Nobody queues all evening just for fun.
      weight('ride', Math.min(...RIDE_IDS.map((ride) => this.waitAt(ride))) > LONG_LINE ? 0 : 0.8 * lean((t.bold + t.sociable) / 2)),
      // The young at heart, and nobody who has to be somewhere at dusk.
      weight('skate', this.games.rules?.id === 'skate' ? 0 : 0.55 * lean(t.bold)),
      // Nobody finds a faith by accident, and it is a long way to go.
      weight('pray', c.faith ? 0.2 * lean((t.patient + t.kind) / 2) : 0),
      weight('home', 0.35),
    ]), false);
  }

  private assign(c: Character, activity: Activity, ordered: boolean, abed = false, bunk: number | null = null) {
    // Whoever lives in a small town has their work and their company there, whatever they were busy with before they moved out.
    if (livesOut(c) && !AT_HOME_OUT_THERE.has(activity)) activity = 'hangout';
    c.abed = abed;
    // The guest house takes people in at any time of day.
    if (activity === 'home' && bunk === null && this.isGuest(c)) bunk = this.world.guestHouse;
    const { open } = this.schedule;
    if (open && activityOf(open) === activity) open.joined.add(c.id);
    // The homeless have to look for a place to rest first, or for a better one to sleep.
    const lost = activity === 'home' && c.homeless && !c.spot && !(c.inside && c.lastNode === bunk);
    // Whoever has just sold a pack has to go and get the next.
    const sold = activity === 'pack' && !c.pack && c.spot?.place !== 'depot';
    // Half-way to one shrine, they have thought better of it.
    const converted = activity === 'pray' && c.spot?.place !== FAITHS[this.faithFor(c)].shrine;
    if (c.activity === activity && !lost && !sold && !converted && (c.phase === 'doing' || c.route.length) && !(c.phase === 'doing' && c.activity === 'hangout')) {
      c.ordered = ordered;
      if (c.phase === 'doing' && !ordered) c.doingUntil = this.time + between(this.r, 80, 200);
      return;
    }
    // From the middle of the scrapyard, first back to its gate.
    const wayOut = c.sneak ? this.scrapyard.wayOut(c) : [];
    this.release(c);
    // From one errand to the next, they remember what they were told to do before the first.
    c.resume = !isErrand(activity) || !ordered || !c.ordered ? null : isErrand(c.activity) ? c.resume : c.activity;
    c.activity = activity;
    c.cooking = c.work = null;
    c.packing = null;
    c.ordered = ordered;
    // They set out for it when the game lets them go, when their patient is up again, or when their ride is over.
    if (c.game || c.voyage || c.care || c.fallen || isAboard(c)) { c.phase = 'going'; return; }
    if (bunk === null && (activity !== 'home' || c.homeless)) this.headFor(c, (livesOut(c) ? null : this.spotAtCamp(activity, abed)) ?? this.findSpot(c, activity === 'home' ? 'hangout' : activity));
    else this.setOut(c, bunk ?? c.home, null);
    c.route.unshift(...wayOut.map((p) => ({ ...p, y: c.baseY, node: -1, road: false })));
  }

  /** Claims a spot and sets off for it. */
  private headFor(c: Character, spot: Spot) {
    c.spot = spot;
    // When every spot is taken, squeeze in beside whoever is there.
    const others = this.standing.on(spot);
    const end = others ? squeezeIn(spot, others, c.activity === 'fish' && spot.place !== 'island', this.brawls.ground, (x, z, enough) => this.crowd.roomAt(x, z, enough), this.r) : { x: spot.x, y: spot.y, z: spot.z };
    this.standing.claim(spot);
    this.setOut(c, spot.node, end);
  }

  private setOut(c: Character, goal: number, end: Vec3 | null) {
    this.route(c, goal, end);
    c.phase = 'going';
    c.hurry = this.packs.pace(c) * (c.activity === 'tame' || c.activity === 'pray' ? EAGER : 1);
    c.inside = false;
  }

  /** By the fire: a place to lie down or to rest for the homeless, and a seat for some of those who stay up. */
  private spotAtCamp(activity: Activity, abed: boolean): Spot | null {
    if (activity !== 'home' && !(this.night && activity === 'hangout' && this.r() < 0.4)) return null;
    const free = this.freeAtCamp(!abed);
    return free.length ? pick(this.r, abed ? free.slice(0, 5) : free) : null;
  }

  /** The home of magic creatures where they are, or are going. */
  private gladeOf({ spot }: Character) { return spot?.glade === undefined ? undefined : this.world.glades[spot.glade]; }

  private findSpot(c: Character, activity: Activity): Spot {
    if (livesOut(c)) {
      const here = this.world.spots.village.filter((s) => s.village === settlementOfDoor(c.home) && !!s.chore === (activity === 'work')), free = here.filter((s) => !this.standing.on(s));
      if (here.length) return pick(this.r, free.length ? free : here);
    }
    if (activity === 'chop') return this.woodland.findSpot(this.skill(c, 'Woodcutting'), c, this.standing, this.r, activityOf(this.schedule.open) === 'chop');
    if (activity === 'ride') return this.pickRide();
    // Some go for a stroll on the pier.
    if (activity === 'hangout' && this.r() < TO_PARK && this.standing.free('park', 1).length) return this.standing.find(['park'], this.r);
    // Or to the islands' bridges, for the view. Not in the dark.
    if (activity === 'hangout' && !this.night) {
      // Half-way over, most people want to see the rest as well.
      if (bridgeAt(c.x, c.z)?.bridge.id === 'gladiator' && this.r() < ONWARDS) return this.standing.find(['colosseum'], this.r, VIEWS);
      if (this.r() < TO_BRIDGE) return this.standing.find(this.r() < 0.6 ? ['gladiator', 'colosseum'] : ['colosseum', 'gladiator'], this.r, VIEWS);
    }
    if (activity === 'pack') this.packs.address(c, false);
    if (activity === 'sail') this.packs.address(c, true);
    // Not during the derby, or those who go would have an unfair advantage.
    if (activity === 'fish' && this.projects.has('footbridge') && activityOf(this.schedule.open) !== 'fish' && this.r() < TO_ISLAND) return this.standing.find(['island', 'beach'], this.r);
    if (activity === 'tame') { const g = this.wilds.gladeFor(c, this.gladeOf(c)); return this.standing.findWhere(g.biome, (s) => s.glade === g.id, this.r); }
    const options: Record<Exclude<Activity, 'home' | 'chop' | 'ride'>, Place[]> = {
      pack: [c.pack ? (c.pack.to as Place) : 'depot'],
      // With goods to sell they pack those first. Without any they go along as guards.
      sail: [!c.pack && this.packs.best(c, true) ? 'depot' : 'harbour'],
      ship: ['shipyard'],
      explore: ['harbour'],
      skate: ['deepend'],
      pray: [FAITHS[this.faithFor(c)].shrine],
      fish: ['pier', 'beach'],
      train: ['dojo'],
      mine: ['mine'],
      bank: ['bank'],
      cook: ['kitchen'],
      eat: ['kitchen tables'],
      heal: ['clinic'],
      smith: ['forge'],
      shop: ['forge counter'],
      sneak: ['scrapyard'],
      tame: ['mumblewood'],
      run: ['track'],
      build: [this.projects.plan.place],
      work: this.r() < 0.5 ? ['market', 'station'] : ['station', 'market'],
      hangout: this.r() < 0.8 ? ['square', 'tavern'] : ['tavern', 'square'],
    };
    const places = options[activity as Exclude<Activity, 'home' | 'chop' | 'ride'>];
    // Quiet people prefer the beach to the busy pier.
    if (activity === 'fish' && this.r() * 200 - 100 > c.temperament.sociable) places.reverse();
    // The six stoves fill up before the pots outside, so that the cookhouse looks alive.
    return this.standing.find(places, this.r, activity === 'cook' ? 3 : undefined);
  }

  /** How many minutes somebody would wait who sets out for a ride now. */
  private waitAt(ride: RideId) { return waitFor(ride, this.standing.endOf(ride).waiting); }

  /** Mostly the rollercoaster, unless its line is much the longest. */
  private pickRide(): Spot {
    const ride = pickWeighted(this.r, RIDE_IDS.map((id) => [id, APPEAL[id] / (1 + this.waitAt(id)) ** 2] as const));
    return this.standing.endOf(ride).spot;
  }

  /** They have stepped off a ride, or out of the foam: once more, back to what they were doing, or on to whatever they have been told to do since. */
  private leavePark(c: Character) {
    this.findFeet(Object.assign(c, { lastNode: -1 }));
    if ((c.activity !== 'ride' && c.activity !== 'skate') || c.phase !== 'doing') return this.resumeLife(c);
    c.phase = 'going';
    c.route = [];
    if (c.ordered || c.userId || this.r() > ONCE_MORE) this.backToIt(c);
    else this.assign(c, c.activity, false);
  }

  private release(c: Character) {
    if (c.spot) this.standing.release(c.spot);
    c.spot = null;
    if (c.sneak) this.scrapyard.leave(c);
    if (c.taming) this.wilds.leave(c);
    // A mob in the middle of a battle stays out until that is over, whatever its owner is told to do meanwhile.
    if (!c.summon?.bout) callBack(c, this.time);
    if (c.run) this.leaveTrack(c);
    // Nobody gets off half-way.
    if (c.fun && !isAboard(c)) this.fair.leave(c);
    if (c.skating && !isAboard(c)) this.skatepark.leave(c);
  }

  /** They stop running wherever they are, and walk on from there. */
  private leaveTrack(c: Character) {
    this.runningTrack.leave(c);
    this.ontoFootway(c);
  }

  /** From somewhere on the running track, people go on along the footway beside it. */
  private ontoFootway(c: Character) {
    const at = trackAt(c.x, c.z);
    if (at) c.lastNode = this.world.lap[Math.round((at.s / LAP) * this.world.lap.length) % this.world.lap.length];
  }

  // --- Walking ------------------------------------------------------------

  private route(c: Character, goal: number, end: Vec3 | null) {
    const stop = this.riders.nextStop(c);
    if (stop === null) {
      c.ride = null;
      this.routeOnFoot(c, goal, end);
      return;
    }
    // On a train, their way goes on from the next station. Until then the train carries them.
    const { x, y, z } = c, at = this.world.nodes[stop];
    this.putAt(c, at.x, at.y, at.z, stop, false);
    this.routeOnFoot(c, goal, end);
    [c.x, c.y, c.z, c.baseX, c.baseY, c.baseZ] = [x, y, z, x, y, z];
  }

  private routeOnFoot(c: Character, goal: number, end: Vec3 | null) {
    const { nodes } = this.world;
    // Set out from exactly where they stand.
    [c.baseX, c.baseZ, c.offX, c.offZ, c.aside] = [c.x, c.z, 0, 0, 0];
    const dist = (n: { x: number; z: number }) => Math.hypot(n.x - c.baseX, n.z - c.baseZ);
    const starts = [{ node: c.lastNode, cost: dist(nodes[c.lastNode]) }];
    // Part-way along a path, the character may also carry on to the node ahead.
    const ahead = c.route[0] && c.route[0].node >= 0 && c.route[0].node !== c.lastNode ? c.route[0].node : null;
    if (ahead !== null) starts.push({ node: ahead, cost: dist(nodes[ahead]) });
    const path = this.lanes.path(starts, goal);
    if (path.length === 1 && end && ahead === null && this.brawls.ground.clear(c, end)) {
      c.route = [{ ...end, node: -1 }];
      return;
    }
    const turnsBack = ahead !== null && path[0] === c.lastNode;
    const before = ahead === null ? null : turnsBack ? ahead : c.lastNode;
    const line = this.lanes.line(path, c.habit, before, !end);
    if (turnsBack) line.unshift(this.lanes.across({ x: c.baseX, y: c.baseY, z: c.baseZ }, ahead!, c.lastNode, c.habit));
    if (end) {
      line.push(...aroundFountain(line[line.length - 1], end).map((p) => ({ ...p, y: end.y, node: -1 })), { ...end, node: -1 });
    }
    // Leaving a spot in the square may also mean going round the fountain first.
    line.unshift(...aroundFountain({ x: c.baseX, z: c.baseZ }, line[0]).map((p) => ({ ...p, y: c.baseY, node: -1 })));
    c.route = rounded({ x: c.baseX, z: c.baseZ }, line);
  }

  private walk(c: Character, dt: number) {
    if (this.riders.travel(c, dt, this.time)) return;
    if (this.stride(c, dt)) this.arrive(c);
    else if (c.moving && this.packs.carries(c)) for (const { skill, pace } of TEACHES.pack) this.gain(c, skill, (dt / 60) * pace);
    this.place(c);
  }

  /** Moves someone on along their route, past everybody they meet. True once they are there. */
  private stride(c: Character, dt: number): boolean {
    this.crowd.look(c, this.time);
    if (this.trainInTheWay(c) || this.games.game?.blocks?.(c, this.aheadOf(c))) c.queues = true;
    if (c.queues) {
      // Shuffle up sideways to make room, and otherwise stand still.
      const { x, z } = c.route[0], d = Math.hypot(x - c.baseX, z - c.baseZ) || 1;
      c.pace = 0.35;
      c.moving = this.stepAside(c, (x - c.baseX) / d, (z - c.baseZ) / d, c.aside, dt * c.pace) > 0.08;
      this.place(c);
      return false;
    }
    let left = c.walkSpeed * c.pace * c.hurry * dt;
    c.moving = true;
    const minute = Math.floor(c.walked / 60);
    c.walked += dt;
    if (Math.floor(c.walked / 60) > minute) this.settleStyle(c);
    while (left > 0 && c.route.length) {
      const next = c.route[0];
      const dx = next.x - c.baseX, dz = next.z - c.baseZ;
      const d = Math.hypot(dx, dz);
      if (d <= left) {
        [c.baseX, c.baseY, c.baseZ] = [next.x, next.y, next.z];
        left -= d;
        if (next.node >= 0) c.lastNode = next.node;
        c.route.shift();
        continue;
      }
      c.baseX += (dx / d) * left;
      c.baseZ += (dz / d) * left;
      c.baseY += (next.y - c.baseY) * (left / d);
      left = 0;
      // Ease over to where there is room, and back onto the route in time to arrive.
      const aside = c.route.length > 1 ? c.aside : Math.max(-d * 0.7, Math.min(d * 0.7, c.aside));
      const { offX, offZ } = c, speed = c.walkSpeed * c.pace * c.hurry;
      this.stepAside(c, dx / d, dz / d, aside, dt);
      c.heading = turnTo(c.heading, Math.atan2((dx / d) * speed + (c.offX - offX) / dt, (dz / d) * speed + (c.offZ - offZ) / dt), dt * 7);
    }
    this.place(c);
    return !c.route.length;
  }

  /** Where somebody will be a few steps from now. */
  private aheadOf(c: Character) {
    const [next] = c.route, dx = next.x - c.x, dz = next.z - c.z, k = Math.min(1, 2.5 / (Math.hypot(dx, dz) || 1));
    return { x: c.x + dx * k, z: c.z + dz * k };
  }

  // --- Lending people to a game -------------------------------------------

  /** Breaks off whatever somebody is caught up in, so that an event can have them. */
  private freeUp(c: Character) {
    if (c.social) this.endSocial(c, false);
    if (c.brawl) this.brawls.drop(c);
    if (c.care) this.clinic.leave(c);
    if (c.fallen) {
      this.afterlife.leave(c);
      this.resumeLife(c);
    }
    this.riders.putOff(c);
    if (c.voyage) {
      this.sea.drop(c);
      // On their way again from the harbour, to whatever they have been told to do since they went to sea.
      this.resumeLife(c);
    }
    if (c.sneak) this.scrapyard.leave(c, true);
    if (c.taming) this.wilds.leave(c, true);
    c.summon = null;
    if (c.run) this.leaveTrack(c);
    if (c.fun || c.skating) {
      const aboard = isAboard(c);
      if (c.fun) this.fair.leave(c); else this.skatepark.leave(c);
      c.lastNode = -1;
      // Whoever was on a ride has no place in the line to go back to.
      if (aboard) this.resumeLife(c);
      else this.findFeet(c);
    }
    if (c.show) this.endShow(c);
  }

  private send(c: Character, node: number | null, way: Vec3[], hurry: number, exit?: Exit) {
    this.findFeet(c);
    c.hurry = hurry;
    c.inside = false;
    const off = (points: Vec3[]) => points.map(({ x, y, z }) => ({ x, y, z, node: -1 }));
    const { x, z } = c;
    if (exit) {
      // The streets begin where the exit leads to, part-way along a path.
      Object.assign(c, { x: exit.way[exit.way.length - 1].x, z: exit.way[exit.way.length - 1].z, lastNode: exit.ends[0] });
      c.route = [{ ...this.world.nodes[exit.ends[1]], node: exit.ends[1] }];
    }
    if (node === null) c.route = off(way);
    else {
      this.route(c, node, way[0] ?? null);
      c.route.push(...off(way.slice(1)));
    }
    if (exit) c.route.unshift(...off(exit.way));
    Object.assign(c, { x, z, baseX: x, baseZ: z, offX: 0, offZ: 0, aside: 0 });
  }

  private put(c: Character, x: number, y: number, z: number, heading = c.heading) {
    [c.x, c.y, c.z, c.heading] = [x, y, z, heading];
    c.route = [];
    // Worked out only when they walk again.
    c.lastNode = -1;
  }

  /** After somebody was put down anywhere: which path are they on? */
  private findFeet(c: Character) {
    if (c.lastNode >= 0) return;
    c.lastNode = this.nodeBy(c.x, c.z, c.y);
    c.baseY = c.y;
  }

  /** The nearest path node with nothing in between, or just the nearest one. */
  private nodeBy(x: number, z: number, y?: number): number {
    const { nodes } = this.world, { ground } = this.brawls;
    // The six nearest, the nearest first. Sorting all of them is slow when a crowd is called together.
    const far: { n: PathNode; d: number }[] = [];
    let within = Infinity;
    for (const n of nodes) {
      const dx = n.x - x, dz = n.z - z;
      // Without the root, which is slow. A hair more, so that rounding never decides here.
      if (dx * dx + dz * dz > within) continue;
      // Not what is right under a platform that they stand on, or over them.
      const d = Math.hypot(dx, dz) + (y !== undefined && Math.abs(n.y - y) > 3 ? 20 : 0);
      if (far.length === 6 && d >= far[5].d) continue;
      let at = far.length;
      while (at > 0 && d < far[at - 1].d) at--;
      far.splice(at, 0, { n, d });
      if (far.length > 6) far.pop();
      if (far.length === 6) within = far[5].d ** 2 * (1 + 1e-9);
    }
    return (far.find(({ n }) => ground.clear({ x, z }, n)) ?? far[0]).n.id;
  }

  private wayTo(c: Character, node: number): number {
    const from = c.lastNode >= 0 ? c.lastNode : this.nodeBy(c.x, c.z);
    const n = this.world.nodes[from];
    return Math.hypot(n.x - c.x, n.z - c.z) + this.lanes.length(from, node);
  }

  /** Back to what they were doing, or to whatever they have been told to do since, from where they are now. */
  private resumeLife(c: Character) {
    if (this.games.rules?.id === 'race' || this.games.rules?.id === 'triathlon') this.ontoFootway(c);
    this.findFeet(c);
    [c.hurry, c.moving, c.phase, c.route] = [1, false, 'going', []];
    this.place(Object.assign(c, { baseX: c.x, baseY: c.y, baseZ: c.z, offX: 0, offZ: 0 }));
    const { resume } = c;
    if (c.abed && this.night) this.goToBed(c);
    else this.assign(c, c.activity, c.ordered);
    c.resume = resume;
  }

  /** The result of a game: everybody gets their prize, and the winner their moment on camera. */
  private finishGame({ name, prize }: GameEventDef, { places, won, note, together, team, lost }: GameResult) {
    if (team && !lost) {
      const [winners, ...others] = places;
      this.payTeam(prize ?? name.toLowerCase(), team, winners, others.flat(), { won, note });
      return;
    }
    // Where people share a place, players go first, so that a prize for one of them is theirs.
    const inOrder = places.flatMap((p) => [...p].sort((a, b) => Number(!!b.userId) - Number(!!a.userId)));
    const ranks = places.flatMap((p, i) => { const first = 1 + places.slice(0, i).reduce((n, q) => n + q.length, 0); return p.map(() => ({ place: first, joint: p.length > 1 })); });
    this.outcome.together = together;
    if (lost) {
      // Nobody did well enough for a medal, but nobody goes home with nothing.
      this.announce(name, `is over. The town ${won}`, { kind: 'event-end' });
      this.payOut(prize ?? name.toLowerCase(), inOrder, { placed: 0 });
      return;
    }
    const [star] = inOrder;
    this.payOut(prize ?? name.toLowerCase(), inOrder, {
      won: together ? `led the town, which ${won}` : won, ranks,
      title: { text: together ?? star.name, note }, caption: together ? `${star.name} and everybody else ${won}` : `${star.name} ${won}`,
    });
  }

  /** An event is over, and these people have died in it, the best of them first. The cameras look at the clinic for `seconds`. Then whoever has won a medal holds up their prize, one after another, wherever they are by then. */
  private revive(dead: Character[], seconds = BACK_AT_CLINIC) {
    if (!dead.length) return;
    const prizes = this.characters.flatMap((c) => c.finds.filter((f) => f.medal));
    prizes.sort((a, b) => MEDALS.indexOf(a.medal!.kind) - MEDALS.indexOf(b.medal!.kind)).forEach((f, i) => { f.after = Math.max(f.after, this.time + seconds + i * NEXT_MEDAL); });
    this.afterlife.bring(dead);
  }

  /** Open ground round a clinic, with a way to the streets. Not on a road, the running track or the lane of the bulls, in somebody else's yard, or where people practise. */
  private floorByClinic(x: number, z: number): number | null {
    const { ground } = this.brawls, y = ground.at(x, z), plot = plotAt(x, z);
    if (y === null || Math.abs(y) > 0.35 || onRoad(x, z) || Math.abs(z - RAIL_Z) < 4 || trackAt(x, z, VERGE) || BULL_LANE.nearest(x, z, 4.4) || (plot && plot.place !== 'clinic')) return null;
    if (this.world.spots.clinic.some((s) => Math.hypot(s.x - x, s.z - z) < 1)) return null;
    return ground.clear({ x, z }, this.world.nodes[this.nodeBy(x, z)]) ? y : null;
  }

  /** Moves someone sideways, to `aside` metres to the right of a route in this direction. Returns how far they still have to go. */
  private stepAside(c: Character, dirX: number, dirZ: number, aside: number, dt: number): number {
    const x = -dirZ * aside - c.offX, z = dirX * aside - c.offZ, far = Math.hypot(x, z);
    const k = Math.min(1, dt * 4, (SIDESTEP * dt) / (far || 1));
    c.offX += x * k;
    c.offZ += z * k;
    return far;
  }

  /** Stop at the level crossing when the train is there or about to be. */
  private trainInTheWay(c: Character): boolean {
    const next = c.route[0];
    if (!next) return false;
    // Where the running track, the country roads and the footpath from Cheese Mountain cross the rails, mostly at a slant.
    for (const { x, z, rail } of LEVEL_CROSSINGS) {
      if (Math.abs(c.baseX - x) > 14 || Math.abs(c.baseZ - z) > 14) continue;
      const here = RAIL.nearest(c.baseX, c.baseZ, 4), there = RAIL.nearest(next.x, next.z, 40);
      return !!here && !!there && here.d > 3 && (there.side !== here.side || there.d < here.d - 0.5) && trainNear(rail, 5, this.time, 6);
    }
    const gap = c.baseZ - RAIL_Z;
    if (Math.abs(gap) < 3 || Math.abs(gap) > 4) return false;
    // The next point of the route may lie just before the rails, or between them.
    const across = c.route.slice(0, 3).find((p) => Math.abs(p.z - c.baseZ) >= 3);
    if (!across || Math.sign(across.z - c.baseZ) !== -Math.sign(gap)) return false;
    const crossing = RAIL.nearest(c.baseX, RAIL_Z, 6);
    return !!crossing && trainNear(crossing.s, 4, this.time, 5);
  }

  private place(c: Character) {
    c.x = c.baseX + c.offX;
    c.y = c.baseY;
    c.z = c.baseZ + c.offZ;
    // No path is laid out there, so the land rises and falls between one node and the next.
    if (onLaughIsland(c.x, c.z) && !c.ride && !c.arena && !c.game) c.y = groundHeight(c.x, c.z) + 0.05;
  }

  private putAt(c: Character, x: number, y: number, z: number, node: number, endsRide = true) {
    if (endsRide) this.riders.putOff(c);
    [c.baseX, c.baseY, c.baseZ, c.offX, c.offZ, c.lastNode] = [x, y, z, 0, 0, node];
    c.route = [];
    this.place(c);
  }

  private arrive(c: Character) {
    c.moving = false;
    c.phase = 'doing';
    const at = this.brawls.beside({ x: c.baseX, z: c.baseZ });
    [c.offX, c.offZ] = [at.x - c.baseX, at.z - c.baseZ];
    if (c.spot) c.heading = c.spot.heading;
    c.inside = c.activity === 'home' && !c.spot;
    const span: Record<Activity, [number, number]> = { fish: [120, 260], train: [80, 180], mine: [240, 480], work: [90, 200], home: [REST_FOR, REST_FOR], bank: [6, 10], hangout: [25, 80], chop: [160, 320], sneak: [150, 300], tame: [420, 720], cook: [120, 240], eat: [14, 22], pack: [0, 0], sail: [150, 260], ship: [110, 240], run: [150, 330], heal: [200, 400], smith: [160, 320], shop: [8, 13], build: [150, 300], ride: [0, 0], skate: [0, 0], explore: [150, 260], pray: [20, 30] };
    // Going from one tree to the next isn't a fresh start.
    if (c.activity !== 'chop' || c.doingUntil < this.time) c.doingUntil = this.time + between(this.r, ...span[c.activity]);
    // Nobody walks all that way for half a minute.
    if (c.activity === 'hangout' && (c.spot?.place === 'gladiator' || c.spot?.place === 'colosseum')) c.doingUntil += between(this.r, 40, 110);
    c.nextResult = this.time + between(this.r, 8, 22);
    if (c.activity === 'pray') {
      c.nextResult = c.doingUntil;
      c.doingUntil += GLAD_FOR;
    }
    if (c.activity === 'cook') this.kitchen.start(c);
    if (c.activity === 'eat') this.kitchen.serve(c);
    // Not everybody at once, and not before they have begun.
    if (c.mobs.length) c.summonAt = Math.max(c.summonAt, this.time + between(this.r, 4, 60));
    if (c.activity === 'pack') {
      const atDepot = c.spot?.place === 'depot';
      if (atDepot) this.packs.start(c);
      c.doingUntil = this.time + this.packs.takes(!atDepot);
    }
    if (c.activity === 'sail' && c.spot?.place === 'depot') {
      this.packs.start(c, true);
      c.doingUntil = this.time + this.packs.takes(false);
    }
    if (c.activity === 'smith') this.forge.start(c);
    if (c.activity === 'build') this.projects.start(c);
  }

  // --- Doing --------------------------------------------------------------

  private act(c: Character, dt: number) {
    c.moving = false;
    // Whatever made them look elsewhere is over: back to the sea, the dummy or the stall.
    if (c.spot && !this.runningTrack.isBusy(c) && !this.fair.isBusy(c)) c.heading = turnTo(c.heading, c.spot.heading, dt * 4);
    if (c.asleep) return;
    if (c.abed) {
      c.restedUntil = this.time + RESTED_FOR;
      return;
    }
    const minutes = dt / 60;
    const live = this.schedule.live;
    const inEvent = activityOf(live) === c.activity;
    // Watching a tree fall teaches nobody anything.
    if (c.spot?.tree === undefined || this.woodland.stands(c.spot.tree)) for (const { skill, pace } of TEACHES[c.activity]) this.gain(c, skill, minutes * pace);
    this.earn(c, minutes * (WORK_PACE[c.activity] ?? 0) * this.keenness(c) * XP_PER_MINUTE);
    if (inEvent) live!.there.add(c.id);
    if (c.mobs.length) this.askMobs(c);
    switch (c.activity) {
      case 'fish':
        this.drift(c, 'patient', 5 * minutes);
        if (this.time >= c.nextResult) this.landFish(c, inEvent ? live : null);
        break;
      case 'train':
        this.drift(c, 'bold', 5 * minutes);
        if (inEvent) live!.scores.set(c.id, (live!.scores.get(c.id) ?? 0) + dt * this.onTheDay(live!, c) * between(this.r, 0.6, 1.4));
        break;
      case 'mine':
        this.drift(c, 'patient', 2 * minutes);
        this.drift(c, 'bold', 2 * minutes);
        if (this.time >= c.nextResult) dig(this.diggings, c, inEvent ? live : null);
        break;
      case 'work':
        this.drift(c, 'sociable', -2 * minutes);
        if (this.time >= c.nextResult) {
          // Carrying crates and sacks all day: whoever is used to loads gets more of it done, and is paid for it.
          const able = this.skill(c, 'Hauling') / MAX_SKILL, pay = Math.round(between(this.r, 2, 6) * (1 + BETTER_PAID * able)) * (inEvent ? 2 : 1);
          c.coins += pay;
          c.nextResult = this.time + between(this.r, 12, 20) / (1 + able / 3);
          if (inEvent) live!.scores.set(c.id, (live!.scores.get(c.id) ?? 0) + pay);
          if (this.r() < 0.012) this.find(c, rollLoot(this.r), 'behind the counter');
        }
        break;
      case 'chop':
        this.drift(c, 'bold', 3 * minutes);
        this.chop(c, dt, inEvent ? live : null);
        break;
      case 'bank':
        if (this.time < c.doingUntil) break;
        this.deposit(c);
        this.backToIt(c);
        return;
      case 'cook':
        this.drift(c, 'kind', 3 * minutes);
        if (this.time < c.nextResult) break;
        this.kitchen.finish(c);
        this.kitchen.start(c);
        if (this.r() < 0.02) this.find(c, rollLoot(this.r), 'at the bottom of a pot');
        break;
      case 'smith':
        this.drift(c, 'patient', 2 * minutes);
        this.drift(c, 'bold', minutes);
        if (this.time < c.nextResult) break;
        if (c.work) this.forge.finish(c);
        this.forge.start(c);
        break;
      case 'shop':
        if (this.time < c.doingUntil) break;
        this.forge.buy(c);
        this.backToIt(c);
        return;
      case 'build':
        this.drift(c, 'kind', 2 * minutes);
        if (this.time < c.nextResult) break;
        if (c.spot?.place !== this.projects.plan.place) {
          // This one is finished, so on to the next.
          this.release(c);
          this.headFor(c, this.findSpot(c, 'build'));
          return;
        }
        this.projects.lay(c);
        if (this.r() < 0.018) this.find(c, rollLoot(this.r), 'under a loose plank');
        break;
      case 'ride':
        // From here on the ride has them.
        if (!c.fun) this.fair.join(c, c.spot!.ride!);
        return;
      case 'skate':
        if (!c.skating) this.skatepark.join(c);
        return;
      case 'eat':
        if (this.time < c.doingUntil) break;
        this.backToIt(c);
        return;
      case 'pray':
        this.drift(c, 'patient', 3 * minutes);
        if (this.time >= c.nextResult) this.worship(c);
        if (this.time < c.doingUntil) return;
        this.backToIt(c);
        return;
      case 'pack':
        this.trade(c, minutes);
        return;
      case 'sail':
        this.drift(c, 'bold', 2 * minutes);
        if (c.spot?.place !== 'depot') break;
        if (this.time < c.doingUntil) return;
        // Packed and ready for the crossing.
        this.packs.finish(c, true);
        this.release(c);
        this.headFor(c, this.standing.find(['harbour'], this.r));
        return;
      case 'explore':
        this.drift(c, 'bold', 2 * minutes);
        break;
      case 'ship':
        this.drift(c, 'patient', 2 * minutes);
        this.sea.build(c);
        break;
      case 'sneak':
        this.drift(c, 'sociable', -2 * minutes);
        if (!c.sneak) this.scrapyard.join(c, { x: c.baseX, z: c.baseZ, heading: c.spot!.heading });
        // Nobody walks off with the dog behind them.
        if (this.scrapyard.isBusy(c)) return;
        break;
      case 'tame':
        this.drift(c, 'kind', 3 * minutes);
        if (!c.taming) this.wilds.join(c, { x: c.baseX, z: c.baseZ, heading: c.spot!.heading }, this.gladeOf(c)!);
        if (this.wilds.isBusy(c)) return;
        // Then on to another landscape, with other creatures.
        if (this.time >= c.doingUntil && c.ordered) {
          const next = this.findSpot(c, 'tame');
          this.release(c);
          return this.headFor(c, next);
        }
        break;
      case 'run':
        this.drift(c, 'bold', 2 * minutes);
        this.drift(c, 'patient', 2 * minutes);
        if (!c.run) {
          // The arena or a game took them away in the middle of a lap.
          if (Math.hypot(c.baseX - c.spot!.x, c.baseZ - c.spot!.z) > 12) return this.setOut(c, c.spot!.node, c.spot!);
          this.runningTrack.join(c, { x: c.baseX, y: c.baseY, z: c.baseZ, heading: c.spot!.heading });
        }
        // They finish the lap that they are on.
        if (this.runningTrack.isBusy(c)) return;
        break;
      case 'heal':
        this.drift(c, 'kind', 3 * minutes);
        if (this.time >= c.nextResult) this.onDuty(c);
        break;
      case 'hangout':
        this.drift(c, 'sociable', 4 * minutes);
        break;
      case 'home':
        c.restedUntil = this.time + RESTED_FOR;
        break;
    }
    // A player's order stands until the next one. Rest is the exception: it ends when they are rested.
    if (this.time >= c.doingUntil && (!c.ordered || c.activity === 'home')) this.choose(c);
  }

  /** People at work let a mob out of its orb now and then. */
  private askMobs(c: Character) {
    const mob = summonForWork(c, this.time, this.r);
    if (!mob) return;
    const { gift, name, grade } = MOBS[mob.kind];
    if (gift.kind === 'dig') c.coins += Math.round(between(this.r, 0.5, 1.5) * gift.coins);
    const nose = gift.kind === 'sniff' && this.r() < gift.percent / 100;
    if (c.userId || gradeOf(mob) > 1) this.moment({ kind: 'tame', score: 34 + gradeOf(mob) * 6 + (c.userId ? 6 : 0), subjects: [c.id], caption: `${c.name} has let out ${mob.name}, ${article(name)} ${name}`, place: this.placeOf(c) });
    if (nose) this.find(c, rollLoot(this.r), `that ${mob.name} the ${name} sniffed out`);
    else if (c.userId && (gradeOf(mob) > 1 || this.r() < 0.25)) this.emit(PRIORITY.progress, 'tame', [c], gift.kind === 'dig' ? `had some coins dug up by ${mob.name} the ${name}` : `is getting help from ${mob.name} the ${grade} ${name}`, { group: 'mobs', plural: 'are getting help from their mobs' });
  }

  /** At the trade post they tie up a pack and set off with it. In a far-off land they sell it, and then go back for the next. */
  private trade(c: Character, minutes: number) {
    this.drift(c, 'patient', 3 * minutes);
    if (this.time < c.doingUntil) return;
    if (c.spot?.place === 'depot') this.packs.finish(c);
    else if (c.pack) {
      this.packs.deliver(c);
      // They take a moment to be glad about it, while a camera may be on them.
      c.cheerUntil = this.time + 4;
      c.doingUntil = this.time + 6;
      return;
    } else if (!c.ordered) return this.choose(c);
    this.release(c);
    this.headFor(c, this.findSpot(c, 'pack'));
  }

  /** After an errand, carry on with what their player told them before. */
  private backToIt(c: Character) {
    if (c.resume) this.assign(c, c.resume, true);
    else this.choose(c);
  }

  /** What they pray to when they get there. */
  private faithFor(c: Character): FaithId { return c.calling ?? c.faith ?? this.nearestFaith(c); }

  /** For those who leave it to chance: wherever the shortest way leads. */
  private nearestFaith(c: Character): FaithId {
    const way = (id: FaithId) => { const s = this.world.spots[FAITHS[id].shrine][0]; return Math.hypot(s.x - c.x, s.z - c.z); };
    return FAITH_IDS.reduce((a, b) => (way(b) < way(a) ? b : a));
  }

  /** They have said their prayer. From the first one on they follow this faith, and a prayer to another one makes them change sides. */
  private worship(c: Character) {
    const id = this.faithFor(c), { name, prayers } = FAITHS[id], before = c.faith;
    c.nextResult = Infinity;
    c.calling = null;
    c.cheerUntil = this.time + GLAD_FOR;
    c.prayers = before === id ? c.prayers + 1 : 1;
    c.faith = id;
    if (before === id) {
      const text = pick(this.r, prayers);
      this.emit(PRIORITY.progress, 'pray', [c], text, { group: `pray ${id}`, plural: `prayed to ${name}` });
      if (c.userId) this.moment({ kind: 'pray', score: 40, subjects: [c.id], caption: `${c.name} ${text}`, place: this.placeOf(c) });
      return;
    }
    const text = before ? `turned from ${FAITHS[before].name} to ${name}` : `now follows ${name}`;
    this.emit(PRIORITY.milestone, 'faith', [c], text, { group: `faith ${id}`, plural: `now follow ${name}` });
    this.moment({ kind: 'pray', score: c.userId ? 62 : 40, subjects: [c.id], caption: `${c.name} ${text}`, place: this.placeOf(c) });
  }

  /** Everything they carry goes in the bank. */
  private deposit(c: Character) {
    if (!c.coins) return;
    const amount = c.coins;
    c.banked += amount;
    c.coins = 0;
    if (c.userId) this.emit(PRIORITY.progress, 'bank', [c], `banked ${coins(amount)}`, { group: 'bank', plural: 'banked their coins' });
  }

  /** What skill and a good or a bad day make of somebody's work in this contest. */
  private onTheDay(contest: OpenEvent, c: Character): number {
    const { days } = contest;
    if (!days.has(c.id)) days.set(c.id, goodDay(this.r, knack(this, c, contest.def.id as SkilledEvent)));
    return days.get(c.id)!;
  }

  /**
   * In the derby even a beginner may have the big one on the line, or nobody without a lot of Fishing would ever have a chance to win.
   * The better they are, the heavier it mostly is.
   */
  private derbyFish(c: Character) {
    const weight = FISH.at(-1)!.max * this.r() ** (2.6 * (1 - 0.95 * knack(this, c, 'derby')));
    return { kind: FISH.find((f) => f.max >= weight)!, weight };
  }

  private landFish(c: Character, derby: OpenEvent | null) {
    const level = this.skill(c, 'Fishing');
    c.nextResult = this.time + between(this.r, 16, 38) / (1 + level / 600) / (1 + toolBoost(c.tools.rod));
    const farOut = c.spot?.place === 'island';
    if (this.r() < 0.05 * (farOut ? ISLAND_LOOT : 1)) {
      this.find(c, rollLoot(this.r), 'on the end of the line');
      return;
    }
    if (this.r() < 0.07) {
      if (c.userId || this.r() < 0.3) this.emit(PRIORITY.progress, 'catch', [c], 'reeled in a boot');
      return;
    }
    const some = derby ? this.derbyFish(c) : null, kind = some?.kind ?? pick(this.r, FISH.filter((f) => f.level <= level));
    const weight = Math.max(0.3, some?.weight ?? kind.max * this.r() ** 2.2 * (farOut ? ISLAND_WEIGHT : 1));
    c.coins += Math.max(1, Math.round(weight));
    this.keep(c, kind.name, 1);
    if (derby && weight > (derby.scores.get(c.id) ?? 0)) {
      const leader = Schedule.ranking(derby)[0]?.[1] ?? 0;
      derby.scores.set(c.id, weight);
      if (weight > leader && leader > 0) {
        this.emit(PRIORITY.big, 'event-lead', [c], `took the derby lead with ${article(kind.name)} ${kind.name} of ${weight.toFixed(1)} lb`);
        this.moment({ kind: 'catch', score: 74, subjects: [c.id], caption: `${c.name} took the derby lead`, place: this.placeOf(c) });
        return;
      }
    }
    const caught = `caught ${article(kind.name)} ${kind.name}, ${weight.toFixed(1)} lb`;
    if (weight >= 12) {
      this.emit(PRIORITY.milestone, 'catch', [c], caught);
      this.moment({ kind: 'catch', score: 55 + Math.min(20, weight / 2), subjects: [c.id], caption: `${c.name} ${caught}`, place: this.placeOf(c) });
    } else if (c.userId) this.emit(PRIORITY.progress, 'catch', [c], caught);
  }

  /** A medic with nobody to rescue practises, and is paid a little for being there. */
  private onDuty(c: Character) {
    const wait = between(this.r, 24, 44);
    c.nextResult = this.time + wait;
    c.coins += Math.max(1, Math.round((wait / 60) * (7 + (6 * this.skill(c, 'Healing')) / MAX_SKILL) * between(this.r, 0.7, 1.3)));
    if (this.r() < 0.03) this.find(c, rollLoot(this.r), 'among the lost property at the clinic');
    else if (c.userId && this.r() < 0.12) this.emit(PRIORITY.progress, 'rescue', [c], pick(this.r, PRACTICE));
  }

  // --- Woodcutting --------------------------------------------------------

  private chop(c: Character, seconds: number, contest: OpenEvent | null) {
    const { woodland, time } = this;
    // A good axe does the same work in less time.
    const dt = seconds * (1 + toolBoost(c.tools.axe));
    const level = this.skill(c, 'Woodcutting'), tree = c.spot?.tree;
    // This goes on while they watch a tree come down. Good woodcutters fell more of them, and would lose the most time by it.
    if (contest) contest.scores.set(c.id, (contest.scores.get(c.id) ?? 0) + (seconds / 1.5) * this.onTheDay(contest, c) * between(this.r, 0.6, 1.4));
    if (tree !== undefined && !woodland.stands(tree)) {
      // Watch it come down, cheer, and go on to the next one.
      if (time >= c.nextResult) this.nextTree(c);
      return;
    }
    if (tree === undefined) {
      // Go and see now and then whether there is room at a tree.
      if (this.cutLog(c, 'pine', dt, level) && this.r() < 0.15) this.nextTree(c);
      return;
    }
    const { spots, wood } = woodland.trees[tree];
    const busy = spots.reduce((n, s) => n + this.standing.on(s), 0);
    // The giant takes too long to wait for, so every log of it counts at once. With few people there, they give up on it after a while.
    if (wood === 'elder' && this.cutLog(c, wood, dt, level) && busy < 6 && !contest && this.r() < 0.08) return this.nextTree(c);
    if (!woodland.chop(tree, c, level, dt, busy, time)) return;
    const at = time + CREAKS;
    const there = this.characters.filter((o) => o.spot?.tree === tree && o.phase === 'doing');
    for (const o of there) o.nextResult = at + TOPPLES + between(this.r, 2.5, 4.5);
    const giant = wood === 'elder';
    const names = there.length > 2 ? `${c.name} and ${there.length - 1} others` : there.map((o) => o.name).join(' and ');
    this.moment({
      kind: 'timber', score: giant ? 88 : 44 + levelFor(wood) / 25 + Math.min(4, there.length) * 2 + (there.some((o) => o.userId) ? 6 : 0),
      subjects: there.slice(0, 5).map((o) => o.id), tree: { id: tree, at }, place: PLACE_NAMES.forest,
      caption: `${names} ${there.length > 1 ? 'are' : 'is'} bringing down ${theTree(wood)}`,
      ...(giant && { title: { text: 'Timber!', note: 'The elder tree is coming down' } }),
    });
  }

  /** One log at a time, for work that no tree falls at the end of. Says whether there is another one done. */
  private cutLog(c: Character, wood: WoodId, dt: number, level: number): boolean {
    c.split += (dt * strength(level)) / WOODS[wood].perLog;
    if (c.split < 1) return false;
    c.split = 0;
    this.takeLogs(c, wood, 1);
    return true;
  }

  /** Pays for the logs they cut, and says how many of those they keep. */
  private takeLogs(c: Character, wood: WoodId, n: number): number {
    const id = logOf(wood);
    c.coins += n * material(id).value;
    return this.keep(c, id, n);
  }

  /** On to another tree, without forgetting how long they meant to be out here. */
  private nextTree(c: Character) {
    this.release(c);
    this.headFor(c, this.findSpot(c, 'chop'));
  }

  /** A tree has hit the ground: everybody gets the logs they cut. */
  private shareOut({ plan: { id: tree, wood }, cutters }: FallenTree) {
    const giant = wood === 'elder';
    for (const [place, { id: who, logs }] of cutters.entries()) {
      const c = this.characters[who];
      // Part of a log is a chance of one, so that nobody loses by sharing a tree.
      const n = giant ? 0 : Math.floor(logs + this.r());
      if (c.spot?.tree === tree && c.phase === 'doing') c.cheerUntil = this.time + between(this.r, 2, 3.5);
      if (n) {
        const kept = this.takeLogs(c, wood, n);
        if (c.userId && kept) this.emit(PRIORITY.progress, 'timber', [c], `cut ${amountOf(logOf(wood), kept)}`);
      }
      // About as often as somebody with a fishing rod: once in nine minutes of work.
      const minutes = (logs * WOODS[wood].perLog) / strength(this.skill(c, 'Woodcutting')) / 60;
      if ((giant && place === 0) || this.r() < minutes / 9) this.find(c, rollLoot(this.r, giant ? 15 : 0), giant ? 'in the hollow of the elder tree' : pick(this.r, HIDING_PLACES));
      else if (c.userId && this.r() < minutes / 14) this.emit(PRIORITY.progress, 'timber', [c], pick(this.r, MISHAPS));
    }
    if (!giant) return;
    const others = cutters.length - 1;
    this.emit(PRIORITY.big, 'timber', [this.characters[cutters[0].id]], `${others > 0 ? `and ${others.toLocaleString('en')} ${others === 1 ? 'other' : 'others'} ` : ''}brought down the elder tree`);
  }

  /** An item of their own, with a line on the ticker. They show it off as soon as they can. */
  reward(c: Character, item: Item, story: string, won: Partial<Pick<Find, 'prize' | 'after' | 'medal'>> = {}) {
    const big = item.grade === 'Epic' || item.grade === 'Legendary';
    this.emit(big ? PRIORITY.big : PRIORITY.milestone, 'loot', [c], /^(forged|bought)/.test(story) ? story : `${story.startsWith('won') ? 'won' : 'found'} ${oneOf(item, item.grade)}`, { item: item.id });
    this.own(c, item, story, won);
  }

  private own(c: Character, item: Item, story: string, won: Partial<Find>) {
    c.owned.add(item.id);
    c.finds.push({ item: item.id, story, prize: false, after: 0, ...won });
  }

  private find(c: Character, item: Item, where: string) {
    this.reward(c, item, `found ${oneOf(item, item.grade)} ${where}`);
  }

  // --- Showing off a find ---------------------------------------------------

  /** Out in the open with their hands free, and not in the way of traffic. */
  private mayShow(c: Character) {
    if (c.inside || c.asleep || sleepsRough(c) || this.isOccupied(c) || this.time < c.finds[0].after) return false;
    // On the platform, unless their train is in.
    if (c.ride) return c.ride.phase === 'wait' && !c.ride.at && !c.moving;
    return c.phase === 'doing' || (c.route.length > 0 && !this.world.nodes[c.route[0].node]?.road && !onRoad(c.x, c.z) && Math.abs(c.baseZ - RAIL_Z) > 5);
  }

  /** They stop what they are doing and hold it up. Only when everyone has seen it do they put it on. */
  private startShow(c: Character) {
    const [{ item: id, story, prize, medal }] = c.finds;
    const { grade, name, slot } = ITEMS[id];
    const wears = gearAfter({ ...c, finds: c.finds.slice(0, 1) })[slot] === id;
    const until = this.time + SHOW_FOR, over = until + (wears ? ADMIRE_FOR : 0);
    const { ahead, turn } = (c.phase === 'doing' && c.spot && makeRoom(c.spot)) || { ahead: 0, turn: 0 };
    c.moving = false;
    c.show = {
      item: id, at: this.time, until, over, wears, faced: c.heading, facing: c.heading + turn,
      x: c.x + Math.sin(c.heading) * ahead, z: c.z + Math.cos(c.heading) * ahead,
    };
    // Whatever they are busy with waits for them.
    c.doingUntil += over - this.time;
    c.nextResult += over - this.time;
    const special = { Common: 0, Uncommon: 0, Rare: 10, Epic: 20, Legendary: 30 }[grade];
    this.moment({
      kind: 'loot', score: medal ? 92 : 58 + special + (prize ? 20 : 0), subjects: [c.id], item: id, medal: !!medal, caption: `${c.name} ${story}`, place: this.placeOf(c),
      title: medal && medal.kind !== 'gold' ? { text: c.name, note: `Won ${medal.kind} in the ${medal.event}` } : special >= 20 ? { text: name[0].toUpperCase() + name.slice(1), note: `${article(grade) === 'an' ? 'An' : 'A'} ${grade} ${prize ? 'prize for' : story.startsWith('forged') ? 'piece by' : story.startsWith('bought') ? 'buy for' : 'find by'} ${c.name}` } : undefined,
    });
  }

  private showOff(c: Character, dt: number) {
    const show = c.show!;
    if (this.time >= show.until && c.finds[0]?.item === show.item) this.putOn(c);
    if (this.time >= show.over) return this.endShow(c);
    const k = Math.max(0, Math.min(1, (this.time - show.at) / STEP_TAKES, (show.over - this.time) / STEP_TAKES));
    c.heading = turnTo(c.heading, show.facing, dt * 9);
    this.place(c);
    c.x += (show.x - c.x) * k;
    c.z += (show.z - c.z) * k;
  }

  private putOn(c: Character) {
    const found = item(c.finds.shift()!.item);
    // Their viewer may have dressed them in the meantime, and has the last word.
    if (!c.chosen.has(found.slot)) wearIfBetter(c.gear, found);
  }

  private endShow(c: Character) {
    const show = c.show!;
    if (this.time < show.until) this.putOn(c);
    c.show = null;
    c.heading = show.faced;
    this.place(c);
  }

  /** Adds to what they have of a material, as far as they can hold it. Returns how many they took. The pay is up to the caller. */
  gather(c: Character, id: MaterialId, n = 1): number {
    const have = c.materials[id] ?? 0;
    const took = Math.max(0, Math.min(n, (material(id).most ?? Infinity) - have));
    if (took) c.materials[id] = have + took;
    return took;
  }

  /** The part of what they cut, dug up or caught that is theirs to keep. A part of one is a chance of one. */
  private keep(c: Character, id: MaterialId, n: number): number { return this.gather(c, id, Math.floor(n * PACE.gathering + this.r())); }

  /** Uses some of a material up. Without enough of it nothing happens, and the answer is false. */
  spend(c: Character, id: MaterialId, n = 1): boolean {
    const left = (c.materials[id] ?? 0) - n;
    if (left < 0) return false;
    if (left) c.materials[id] = left;
    else delete c.materials[id];
    return true;
  }

  /** A viewer dresses their character by hand. */
  equip(id: number, slot: Slot, item: ItemId | null): EquipResult {
    const c = this.characters[id];
    if (!c) return { ok: false, reason: 'no-such-character' };
    if (item && !c.owned.has(item)) return { ok: false, reason: 'not-owned' };
    if (item && ITEMS[item].slot !== slot) return { ok: false, reason: 'wrong-slot' };
    c.gear[slot] = item;
    c.chosen.add(slot);
    return { ok: true };
  }

  /** A viewer changes how their character looks, apart from clothes. */
  restyle(id: number, part: keyof Appearance, value: string): RestyleResult {
    const c = this.characters[id];
    if (!c) return { ok: false, reason: 'no-such-character' };
    if (!Object.hasOwn(LOOKS, part) || !LOOKS[part].includes(value)) return { ok: false, reason: 'no-such-look' };
    c.appearance[part] = value;
    c.restyled++;
    return { ok: true };
  }

  // --- Growing ------------------------------------------------------------

  skill(c: Character, s: Skill) { return c.skills[s] ?? 0; }

  /** How much faster they learn: after a rest and a meal, with a library in town, and while everybody is happy about something they built. */
  private keenness(c: Character) { return (this.time < c.restedUntil ? 1.1 : 1) * (this.projects.has('library') ? 1 + LIBRARY_HELPS : 1) * (this.time < this.projects.feastUntil ? 1 + FEAST_HELPS : 1) * (this.time < c.fedUntil ? 1 + c.fed : 1); }

  /**
   * Gives someone experience, and with it their level. `gain` does this for every minute of practice,
   * so it is only for what comes on top or teaches no skill: a prize, a delivery, a finished building.
   * How much of it they get is up to `PACE`.
   */
  earn(c: Character, xp: number) {
    if (!(xp > 0)) return;
    const before = levelAt(c.xp);
    c.xp = Math.min(xpAt(MAX_LEVEL), c.xp + xp * PACE.experience * (c.userId ? 1 : PACE.residents));
    const level = levelAt(c.xp);
    if (level === before) return;
    // A new level is rare enough for a player to hear about every one.
    const big = Math.floor(level / 5) > Math.floor(before / 5);
    if (!big && !c.userId) return;
    this.emit(big && c.userId ? PRIORITY.milestone : PRIORITY.progress, 'level', [c], `reached level ${level}`, { group: `level ${level}`, level });
    if (big && c.userId) this.moment({ kind: 'level', score: 56, subjects: [c.id], caption: `${c.name} reached level ${level}`, place: this.placeOf(c) });
  }

  private gain(c: Character, s: Skill, minutes: number) {
    const learned = minutes * this.keenness(c);
    // Also from a skill that can't go any higher.
    this.earn(c, learned * XP_PER_MINUTE);
    let level = this.skill(c, s);
    const before = level;
    if (level >= MAX_SKILL) return;
    let have = (c.progress[s] ?? 0) + learned * lessonsWith(c, s) * (c.userId ? 1 : PACE.residents);
    while (level < MAX_SKILL && have >= minutesForNext(level)) {
      have -= minutesForNext(level);
      level++;
      // New characters hear about their first few points; after that, players hear about every fifth.
      if (level % 10 === 0 || (c.userId && (level === 1 || level === 3 || level % 5 === 0))) {
        this.emit(level % 25 === 0 ? PRIORITY.milestone : PRIORITY.progress, 'level', [c], `reached ${s} ${level}${opens(s, level)}`, { group: `${s} ${level}`, skill: s, level });
        if (level % 25 === 0) this.moment({ kind: 'level', score: 56, subjects: [c.id], caption: `${c.name} reached ${s} ${level}`, place: this.placeOf(c) });
      }
    }
    c.skills[s] = level;
    c.progress[s] = have;
    if (level === before) return;
    if (s === 'Running') this.hasten(c);
    this.settleStyle(c);
  }

  /** What somebody does all day shows in the way they fight. Players hear about it when that changes. */
  private settleStyle(c: Character, tell = true) {
    const { style } = fightStyleOf((s) => this.skill(c, s), c.walked, c.userId !== null);
    if (style === c.style) return;
    c.style = style;
    if (tell && c.userId && style !== 'box') this.emit(PRIORITY.milestone, 'level', [c], FIGHT_STYLES[style].now, { group: `style ${style}` });
  }

  /** Runners walk faster, wherever they go. */
  private hasten(c: Character) { c.walkSpeed = c.stroll * strideOf(this.skill(c, 'Running')); }

  private drift(c: Character, trait: keyof Temperament, by: number) {
    c.temperament[trait] = Math.max(-100, Math.min(100, c.temperament[trait] + by));
  }

  // --- Meeting people -----------------------------------------------------

  private meetings() {
    const cells = new Map<string, Character[]>();
    for (const c of this.characters) {
      if (!this.isFree(c) || this.time <= c.socialReadyAt || (isBusy(c) && this.isTakingPart(c))) continue;
      const key = `${Math.floor(c.x / 3)}:${Math.floor(c.z / 3)}`;
      const cell = cells.get(key);
      if (cell) cell.push(c);
      else cells.set(key, [c]);
    }
    for (const cell of cells.values()) for (let i = 1; i < cell.length; i++) {
      const [a, b] = [cell[i - 1], cell[i]];
      const busy = isBusy(a) || isBusy(b);
      if (a.social || b.social || Math.hypot(a.x - b.x, a.z - b.z) > (busy ? BESIDE_DISTANCE : MEET_DISTANCE)) continue;
      const warmth = (a.temperament.sociable + b.temperament.sociable) / 200;
      // Friends stop to talk and rivals never let it lie, so stories carry on.
      const history = this.bond(a, b);
      const known = history >= FRIENDS_AT || history <= RIVALS_AT ? 0.25 : 0;
      if (this.r() < (0.115 + 0.08 * warmth + known) * (busy ? BESIDE_CHANCE : 1) && !this.byRails(a) && !this.byRails(b)) this.meet(a, b);
    }
  }

  /** On their way over the rails, or about to be: no place to stop, because they only look out for trains before they step onto them. */
  private byRails(c: Character) { return c.route.length > 0 && !!RAIL.nearest(c.x, c.z, 5); }

  /** In the middle of a turn at the scrapyard or with a wild creature, or a lap of the track, which nothing small should break off. */
  private isOccupied(c: Character) { return this.scrapyard.isBusy(c) || this.runningTrack.isBusy(c) || this.wilds.isBusy(c) || this.fair.isBusy(c) || this.skatepark.isBusy(c); }

  /** Out and about, awake, and not caught up in anything. */
  private isFree(c: Character) { return !isAway(c) && !c.brawl && !c.care && !c.show && !c.ride && !c.inside && !c.social && !c.asleep && !sleepsRough(c) && !this.isOccupied(c) && !c.finds.some((f) => f.medal); }

  bond(a: Character, b: Character) { return this.bonds[a.id].get(b.id) ?? 0; }

  private setBond(a: number, b: number, bond: number) {
    this.bonds[a].set(b, bond);
    this.bonds[b].set(a, bond);
  }

  meet(a: Character, b: Character) {
    const bond = this.bond(a, b);
    // Rivals never let it lie. Anyone else but a friend may rub them up the wrong way.
    const row = bond <= RIVALS_AT || (bond < FRIENDS_AT && this.r() < 0.2 + heatBetween(a, b) * 0.25);
    const kind: Social['kind'] = row ? 'argue' : 'chat';
    const about = row ? rowOver(this.r) : undefined;
    const until = this.time + between(this.r, 9, 15);
    a.social = { kind, other: b.id, until, about };
    b.social = { kind, other: a.id, until, about };
    // Nobody argues sitting down.
    if (row) for (const c of [a, b]) if (isSeated(c)) {
      [c.offX, c.offZ] = [Math.sin(c.spot!.heading) * STEP_OFF, Math.cos(c.spot!.heading) * STEP_OFF];
      this.place(c);
    }
    const towards = Math.atan2(b.x - a.x, b.z - a.z);
    if (row || !isSeated(a)) a.heading = towards;
    if (row || !isSeated(b)) b.heading = towards + Math.PI;
    const place = this.placeOf(a);
    const who = `${a.name} and ${b.name}`;
    const players = (a.userId ? 6 : 0) + (b.userId ? 6 : 0);
    if (kind === 'chat') this.moment({ kind, score: 24 + players + bond, subjects: [a.id, b.id], caption: `${who} ${bond >= FRIENDS_AT ? 'are catching up' : pick(this.r, [aboutWeather(this.weather).talk, ...CHATS])}`, place });
    if (kind === 'argue') this.moment({ kind, score: 52 + players, subjects: [a.id, b.id], caption: `${who} are arguing about ${about}`, place });
  }

  /** `mayFight` is false when something bigger has cut a row short. */
  private endSocial(a: Character, mayFight = true) {
    const { kind, other, about } = a.social!;
    const b = this.characters[other];
    a.social = b.social = null;
    for (const c of [a, b]) if (isSeated(c)) {
      c.offX = c.offZ = 0;
      c.heading = c.spot!.heading;
      this.place(c);
    }
    a.socialReadyAt = this.time + between(this.r, 25, 60);
    b.socialReadyAt = this.time + between(this.r, 25, 60);
    if (kind === 'chat') for (const c of [a, b]) this.drift(c, 'kind', 0.5);
    else if (mayFight && this.brawls.mayStart(a, b) && this.r() < this.fightChance(a, b) && !this.slipsAway(a, b) && !this.slipsAway(b, a) && this.comeToBlows(a, b, about!)) return;
    this.warmTo(a, b, kind === 'chat' ? 1 : -1);
  }

  /** With their fists, or with their mobs if both have any. Good tamers like to show off what they have, and good fighters would rather do it themselves. */
  private comeToBlows(a: Character, b: Character, about: string) {
    const lead = [a, b].reduce((n, c) => n + this.skill(c, 'Taming') - this.skill(c, 'Self-defense'), 0) / MAX_SKILL;
    const mobs = canBattle(a, b) && this.r() < Math.min(0.92, Math.max(0.45, MOB_BATTLES + lead));
    // A mob battle takes more room.
    return (mobs && this.brawls.start(a, b, about, true)) || this.brawls.start(a, b, about);
  }

  /** For testing: a street fight right now, between somebody and whoever is nearest. */
  stageFight(c: Character): boolean {
    const far = (o: Character) => Math.hypot(o.x - c.x, o.z - c.z);
    return this.isFree(c) && this.characters.filter((o) => o !== c && this.isFree(o)).sort((a, b) => far(a) - far(b)).slice(0, 6).some((o) => this.brawls.start(c, o, rowOver(this.r)));
  }

  /** For testing: a mob battle right now, between somebody and whoever is nearest. Whoever has no mobs is given some. */
  stageMobBattle(c: Character, foe?: Character): boolean {
    const far = (o: Character) => Math.hypot(o.x - c.x, o.z - c.z);
    const near = foe ? [foe] : this.characters.filter((o) => o !== c && this.isFree(o)).sort((a, b) => far(a) - far(b)).slice(0, 6);
    if (!this.isFree(c)) return false;
    for (const o of [c, ...near.slice(0, 1)]) if (!o.mobs.length) for (const kind of ['croakle', 'boltbeard', 'cinderpug'] as const) o.mobs.push(newMob(this.r, kind, Math.floor(this.r() * MOB_LOOKS), o.mobs));
    return near.some((o) => canBattle(c, o) && this.brawls.start(c, o, rowOver(this.r), true));
  }

  /** How likely a row is to end in a fight. Players are likelier to, because somebody is watching for them. */
  private fightChance(a: Character, b: Character) {
    return (this.bond(a, b) <= RIVALS_AT ? 0.55 : 0.2) + (a.userId || b.userId ? 0.12 : 0) + heatBetween(a, b) * 0.6;
  }

  /** Stealth is also good for not being there any more when a row turns nasty. */
  private slipsAway(c: Character, from: Character): boolean {
    if (this.r() >= (SLIPS_AWAY * this.skill(c, 'Stealth')) / MAX_SKILL) return false;
    this.emit(PRIORITY.progress, 'sneak', [c], `slipped away before ${from.name} could throw a punch`);
    return true;
  }

  /** Two people like each other a little more, or a little less. */
  private warmTo(a: Character, b: Character, by: number) {
    const before = this.bond(a, b);
    const after = Math.max(-5, Math.min(6, before + by));
    this.setBond(a.id, b.id, after);
    if (after === FRIENDS_AT && before < FRIENDS_AT) this.emit(PRIORITY.progress, 'friends', [a, b], 'are now friends');
    if (after === RIVALS_AT && before > RIVALS_AT) this.emit(PRIORITY.progress, 'rivals', [a, b], 'are now rivals');
  }

  // --- Building together --------------------------------------------------

  /** A project is finished: everybody on the site cheers, and the cameras come to see it. */
  private celebrate(plan: Plan, builders: Character[], title: { text: string; note: string }) {
    const { floor } = this.projects;
    for (const c of this.characters) if (c.activity === 'build' && c.phase === 'doing') {
      c.cheerUntil = this.time + between(this.r, 11, 15);
      c.nextResult = c.cheerUntil + between(this.r, 0, 5);
      c.doingUntil = Math.max(c.doingUntil, c.nextResult + 5);
    }
    this.moment({ kind: 'built', score: 94, subjects: [], built: { id: plan.id, floor: Math.max(0, floor - 1) }, caption: `${title.text[0].toUpperCase()}${title.text.slice(1)}${builders.length ? `. ${title.note}` : ''}`, place: PLACE_NAMES[plan.place], title });
  }

  // --- Events -------------------------------------------------------------

  private runSchedule() {
    const { gathering, started, ended } = this.schedule.update(this.time);
    if (activityOf(gathering ?? null) === 'chop') this.woodland.regrowElder(this.time);
    if (gathering) {
      const { def, joined } = gathering;
      // Without saying how soon: it takes a while to cross the screen. The events list has the countdown.
      this.announce(def.name, `starts soon. Type ${def.command} to join in`, { during: def.name, until: gathering.start - CROSSING });
      if (def.kind === 'arena') {
        if (def.venue === 'royale') this.clearIsland(false);
        this.arena.openEntries(gathering);
        return;
      }
      if (def.kind === 'game') {
        this.games.openEntries(gathering, def.id);
        return;
      }
      // Some people drop what they are doing and go. Players who were given an order stay with it.
      for (const c of this.characters) {
        if (c.asleep || c.voyage) continue;
        if (c.activity === def.activity) joined.add(c.id);
        // In bed with an order: out for the event they were told to do, and for no other.
        else if (c.abed && c.resume) { if (c.resume === def.activity) this.getUp(c); }
        else if (!c.ordered && !livesOut(c) && this.r() < 0.4) this.assign(c, def.activity, false);
      }
    }
    if (started?.def.kind === 'arena') {
      if (!this.arena.liftOff()) {
        this.announce(started.def.name, 'is called off, because nobody came to fight');
        started.end = this.time;
      } else if (started.def.venue === 'royale') this.clearIsland(true);
    } else if (started?.def.kind === 'game') {
      if (!this.games.begin()) {
        this.announce(started.def.name, 'is called off, because nobody came');
        started.end = this.time;
      }
    } else if (started) {
      this.announce(started.def.name, `has started. Type ${started.def.command} to join in`, { kind: 'event-start', during: started.def.name, until: started.end - CROSSING });
      for (const c of this.characters) if (this.isTakingPart(c)) c.cheerUntil = this.time + 4;
    }
    if (started) this.outcome = { event: started.def.name, medals: [], brackets: [], at: -Infinity };
    if (ended) this.ticker.over(ended.def.name);
    if (ended?.def.kind === 'contest') this.endContest(ended, ended.def);
  }

  /** Is Last Laugh Island free for the magic creatures, and will it be for long enough to go there? */
  private get isleOpen() {
    const royale = ({ def }: { def: EventDef }) => def.kind === 'arena' && def.venue === 'royale', { open, upcoming, held } = this.schedule;
    return !(open && royale(open)) && (held || !upcoming.some((e) => royale(e) && e.start < this.time + ISLE_TRIP));
  }
  get battleOnIsland() { const { live } = this.schedule; return live?.def.kind === 'arena' && live.def.venue === 'royale'; }

  /** The creatures and whoever is out there with them make way for a battle. First people are told to move on, and when it begins, `now`, the last of them are back at the roost. Those who fight get there when they are out of it. */
  private clearIsland(now: boolean) {
    for (const c of this.characters) {
      if (c.arena || c.game) continue;
      const bound = this.gladeOf(c)?.isle;
      if (!now) { if (bound && !this.wilds.isBusy(c) && !c.asleep && !c.brawl) this.assign(c, c.activity, c.ordered); continue; }
      this.offIsland(c);
    }
  }

  /** Back to the roost with whoever is on Last Laugh Island, and on with something else, also for those who were on their way there. False if this person has nothing to do with it. */
  private offIsland(c: Character): boolean {
    const there = onLaughIsland(c.x, c.z) || c.ride?.line === 'laugh';
    if (!there && !this.gladeOf(c)?.isle) return false;
    this.freeUp(c);
    if (there) { const { x, y, z } = this.world.nodes[this.world.stops.roost]; this.putAt(c, x, y, z, this.world.stops.roost); }
    this.resumeLife(c);
    return true;
  }

  /** Everyone who was there gets something. Places go by score, and without one people only get the prize for taking part. */
  private endContest({ joined, there, scores }: OpenEvent, { prize, wonWith }: Contest) {
    const ranking = Schedule.ranking({ scores });
    const ids = [...ranking.map(([id]) => id), ...[...there].filter((id) => !scores.has(id))];
    this.payOut(prize, ids.map((id) => this.characters[id]), {
      joined: joined.size, placed: ranking.length, won: ranking.length ? `won the ${prize} with ${wonWith(ranking[0][1])}` : undefined,
    });
  }

  /**
   * Ends an event: names the winner, and pays everyone who took part. `event` reads on from "the", and `inOrder` has the best first.
   * Only the first `placed` have a place. The others get the prize for taking part.
   * Where people share a place, `ranks` says which. The order still decides who gets what, so that nobody's share depends on how many tied.
   */
  payOut(event: string, inOrder: Character[], { joined = inOrder.length, placed = inOrder.length, won = `won the ${event}`, title, caption = `${inOrder[0]?.name} won the ${event}`, ranks }: PayOut = {}) {
    const entered = inOrder.length;
    if (!entered) return;
    const brackets = bracketsFor(entered, { joined, placed });
    const top: Character[] = [], rest: Character[] = [];
    inOrder.forEach((c, i) => {
      const place = i + 1;
      const got = this.award(c, place, brackets, event, 0, this.time + PRIZE_WAITS + i * NEXT_MEDAL);
      const { medal } = bracketAt(brackets, place);
      if (medal === 'gold') {
        this.emit(PRIORITY.event, 'event-end', [c], `${won}, and got ${got}`);
        this.moment({
          kind: 'winner', score: 95, subjects: [c.id], caption, place: this.placeOf(c),
          title: title ?? { text: c.name, note: won[0].toUpperCase() + won.slice(1) },
        });
        return;
      }
      const text = `${place <= placed ? `finished ${ranks?.[i].joint ? 'joint ' : ''}${ordinal(ranks?.[i].place ?? place)} of ${entered.toLocaleString('en')}` : 'took part'} in the ${event}, and got ${got}`;
      if (medal) this.emit(PRIORITY.big, 'medal', [c], text);
      else if (c.userId) {
        (place < brackets.at(-1)!.from ? top : rest).push(c);
        this.note(c, text, true);
        this.tell({ at: this.time, kind: 'prize', who: [personRef(c)], text, place: this.placeOf(c), priority: PRIORITY.milestone });
      }
    });
    if (!placed) this.showResults(brackets);
    // One line for all of them together, because a line each would fill the ticker for an hour.
    this.thank(top, `won top prizes in the ${event}`);
    this.thank(rest, `got prizes in the ${event}`);
  }

  /**
   * Ends an event that a team has won. Everybody on it gets the same, and nobody comes first among them. All the others get the prize for taking part.
   * `team` begins a sentence: "The Red team". `won` reads on from the name of anyone on it: "won the paintball with the Red team".
   * The first of the winners is the one that the camera goes to.
   */
  payTeam(event: string, team: string, winners: Character[], others: Character[], { won, note = '' }: { won: string; note?: string }) {
    if (!winners.length) return;
    const brackets = teamBrackets(winners.length, winners.length + others.length), [first] = brackets, [star] = winners;
    const each = `a gold medal and ${coins(first.coins)}`;
    for (const c of winners) {
      c.coins += first.coins;
      c.medals.gold++;
      this.earn(c, first.xp);
      const item = prizeItem(this.r, first, 0), text = `${won}, and got ${each}`;
      if (item) {
        // Without a line on the ticker for each of them, which might be hundreds. They don't all hold it up at the same time either.
        const story = `won ${oneOf(item, item.grade)} in the ${event}`;
        this.own(c, item, story, { after: this.time + PRIZE_WAITS + this.r() * Math.min(winners.length, 60) });
        this.note(c, story);
        this.tell({ at: this.time, kind: 'loot', who: [personRef(c)], text: story, place: this.placeOf(c), priority: PRIORITY.milestone, item: item.id });
      }
      this.note(c, text);
      this.tell({ at: this.time, kind: c === star ? 'event-end' : 'medal', who: [personRef(c)], text, place: this.placeOf(c), priority: c === star ? PRIORITY.event : PRIORITY.big });
    }
    const players = winners.filter((c) => c.userId), more = winners.length - 1;
    this.thank(players.length ? players : winners, `${won}, and got ${each}${more ? ' each' : ''}`, { priority: PRIORITY.event, of: winners.length });
    this.moment({
      kind: 'winner', score: 95, subjects: [star.id], place: this.placeOf(star), title: { text: `${team} wins`, note },
      caption: `${star.name} ${more ? `and ${more.toLocaleString('en')} ${more === 1 ? 'other' : 'others'} ` : ''}${won}`,
    });
    for (const c of others) {
      const text = `took part in the ${event}, and got ${this.award(c, winners.length + 1, brackets, event, 0)}`;
      if (!c.userId) continue;
      this.note(c, text, true);
      this.tell({ at: this.time, kind: 'prize', who: [personRef(c)], text, place: this.placeOf(c), priority: PRIORITY.milestone });
    }
    this.thank(others.filter((c) => c.userId), `got prizes in the ${event}`);
    this.outcome.team = { name: team, people: winners.length, coins: first.coins };
    this.showResults(brackets);
  }

  /** Names a few people on the ticker, whoever it is this time, and counts the others, out of all that it is true `of`. */
  private thank(people: Character[], text: string, { priority = PRIORITY.milestone as number, of = people.length } = {}) {
    if (!people.length) return;
    const first = Math.floor(this.r() * people.length);
    const names = [...people.slice(first), ...people.slice(0, first)].slice(0, 3).map((c) => c.name);
    const more = of - names.length;
    this.ticker.push({ priority, names, text: more ? `and ${more.toLocaleString('en')} more ${text}` : text }, this.time);
  }

  /** Pays someone what their place in an event is worth. Returns what they got, apart from the item that they will show off. */
  private award(c: Character, place: number, brackets: Bracket[], event: string, legendary: number, after = 0): string {
    const bracket = bracketAt(brackets, place);
    const { medal } = bracket;
    c.coins += bracket.coins;
    this.earn(c, bracket.xp);
    const item = prizeItem(this.r, bracket, legendary);
    if (item) this.reward(c, item, `won ${oneOf(item, item.grade)} in the ${event}`, medal ? { prize: true, after, medal: { kind: medal, event } } : {});
    if (!medal) return coins(bracket.coins);
    c.medals[medal]++;
    // The cameras come to them one by one, so they had better still be there.
    c.doingUntil = Math.max(c.doingUntil, after + 2);
    this.outcome.medals.push({ medal, name: c.name, player: c.userId !== null, coins: bracket.coins });
    if (medal === 'gold') this.showResults(brackets);
    return `a ${medal} medal and ${coins(bracket.coins)}`;
  }

  private showResults(brackets: Bracket[]) {
    this.outcome.brackets = bracketRows(brackets);
    this.outcome.at = this.time;
  }

  /** Who won what, for a while after an event. */
  get results(): EventResults | null {
    const { at, event, together, team, medals, brackets } = this.outcome;
    if (this.time - at > RESULTS_FOR) return null;
    return { event, together, team, medals: [...medals].sort((a, b) => MEDALS.indexOf(a.medal) - MEDALS.indexOf(b.medal)), brackets };
  }

  /** Notices a new season, or a change in the weather. */
  private lookOutside() {
    const season = seasonAt(this.age), weather = weatherKindAt(this.age);
    if (season !== this.season) this.announce(season[0].toUpperCase() + season.slice(1), 'has begun');
    if (weather !== this.weather && this.arena.phase === 'closed') {
      const [who, what] = aboutWeather(weather).news;
      this.ticker.push({ priority: PRIORITY.filler, names: [who], text: what }, this.time);
    }
    this.season = season;
    this.weather = weather;
  }

  /** Here for the event that is open, rather than still on the way or off doing something else. */
  isTakingPart(c: Character): boolean {
    const { open } = this.schedule;
    if (open?.def.kind === 'arena') return this.arena.inBattle(c);
    if (open?.def.kind === 'game') return this.games.has(c);
    return !!open && !isAway(c) && !c.brawl && !c.care && c.activity === open.def.activity && c.phase === 'doing' && !c.asleep;
  }

  // --- For the admin page -------------------------------------------------

  /** Gives anybody something to do, as if they had been told to in chat. */
  command(c: Character, command: CommandName) {
    if (c.userId) this.hear({ userId: c.userId, name: c.name, color: c.color, command });
    else this.obey(c, command);
  }

  /** Ends the event that is open. One that is under way still hands out its prizes, with everybody where they are by now. */
  callOff() {
    const { open, live } = this.schedule;
    if (!open) return;
    if (open.def.kind === 'arena') this.arena.cutShort();
    else if (open.def.kind === 'game') this.games.cutShort();
    else if (live) live.end = this.time;
    if (live) return;
    this.schedule.drop();
    this.ticker.over(open.def.name);
    this.announce(open.def.name, 'is called off');
  }

  /** Takes a test player out of the town, until they are heard from again. False while an event, a fight or a ship still needs them. */
  sendAway(c: Character): boolean {
    if (isAway(c) || c.brawl) return false;
    this.freeUp(c);
    // Whoever rests by the fire has to get up first.
    this.release(c);
    [c.finds, c.pack, c.homeless, c.activity] = [[], null, false, 'hangout'];
    this.assign(c, 'home', false);
    this.skipWalk(c);
    [c.asleep, c.resume, c.awakeUntil] = [true, null, this.time];
    return true;
  }

  setSkill(c: Character, s: Skill, level: number) {
    [c.skills[s], c.progress[s]] = [level, 0];
    this.hasten(c);
  }

  // --- Reporting ----------------------------------------------------------

  /** Be told about everything that happens. */
  onEvent(listener: (e: GameEvent) => void) { this.listeners.push(listener); }

  private announce(event: string, text: string, { kind, ...line }: { kind?: GameEvent['kind'] } & Pick<NewLine, 'until' | 'during'> = {}) {
    this.ticker.push({ priority: PRIORITY.event, names: [event], text, ...line }, this.time);
    if (kind) this.tell({ at: this.time, kind, who: [], text: `${event} ${text}`, place: '', priority: PRIORITY.event });
  }

  private tell(e: GameEvent) { for (const l of this.listeners) l(e); }

  /** Record something that happened: on the ticker, in diaries, and to anyone listening. */
  private emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string, { plural, ...extra }: Pick<GameEvent, 'group' | 'skill' | 'level' | 'item'> & { plural?: string } = {}) {
    this.ticker.push({ priority: this.newsworth(priority, kind, who), names: who.map((c) => c.name), text, plural, group: extra.group }, this.time);
    this.tell({ at: this.time, kind, who: who.map(personRef), text, place: this.placeOf(who[0]), priority, ...extra });
    if (who.length === 2) {
      const what = kind === 'friends' ? 'became friends with' : 'became rivals with';
      this.note(who[0], `${what} ${who[1].name}`);
      this.note(who[1], `${what} ${who[0].name}`);
    } else this.note(who[0], text, MINOR.has(kind));
  }

  /** There is only room for one line every few seconds, so players come before residents, and what they achieve before what they do all day. */
  private newsworth(priority: number, kind: GameEvent['kind'], who: Character[]): number {
    if (priority <= PRIORITY.big) return priority;
    if (!who.some((c) => c.userId)) return PRIORITY.filler;
    return priority === PRIORITY.progress && MINOR.has(kind) ? PRIORITY.everyday : priority;
  }

  private note(c: Character, text: string, minor = false) {
    if (!c.userId) return;
    c.diary.push({ at: this.time, text, minor });
    if (c.diary.length <= DIARY_LENGTH) return;
    // Forget an everyday catch, a meal or a trip to the bank before anything they would want to look back on.
    const forget = c.diary.findIndex((d) => d.minor);
    c.diary.splice(Math.max(0, forget), 1);
  }

  private moment(m: Moment) {
    if (CHEERS.has(m.kind)) for (const id of m.subjects) this.characters[id].cheerUntil = this.time + 5;
    // Stay bounded even when nobody is collecting, as in tests.
    if (this.moments.length > 200) this.moments.shift();
    this.moments.push(m);
  }

  takeMoments(): Moment[] {
    const m = this.moments;
    this.moments = [];
    return m;
  }

  /** The next line for the ticker, once there is room for it. In a quiet moment that is a small true fact, so that the strip doesn't run empty. */
  nextNews(): TickerLine | null {
    const news = this.ticker.next(this.time);
    if (news) return news;
    this.filler();
    return this.ticker.next(this.time);
  }

  private filler() {
    const busy = this.characters.filter((c) => !isAway(c) && !c.brawl && !c.care && !c.show && !c.ride && c.phase === 'doing' && !c.inside && c.activity !== 'hangout');
    if (!busy.length) return;
    const c = pick(this.r, busy);
    const money = c.banked > c.coins ? `has ${coins(c.banked)} in the bank` : c.coins > 0 && `is carrying ${coins(c.coins)}`;
    const text = money && this.r() < 0.5 ? money : `is ${this.describe(c)}`;
    this.ticker.push({ priority: PRIORITY.filler, names: [c.name], text }, this.time);
  }

  placeOf(c: Character): string {
    if (c.arena && !inTown(c.arena)) return groundsAt(c.x, c.z)?.name ?? 'Up in the air';
    if (c.game?.place) return c.game.place;
    if (c.fallen) return CLINICS[c.fallen.clinic].name;
    if (c.voyage) return this.sea.placeOf(c.voyage);
    if (c.ride) return c.ride.phase === 'aboard' ? (c.ride.line === 'rail' ? ON_TRAIN : ON_RAY) : STATIONS[c.ride.phase === 'alight' ? c.ride.to : c.ride.from];
    if (c.fun) return PLACE_NAMES.park;
    if (c.skating) return PLACE_NAMES.deepend;
    if (c.inside) return c.lastNode === this.world.guestHouse ? PLACE_NAMES.guesthouse : 'At home';
    const corner = this.gladeOf(c)?.title;
    if (c.phase === 'doing' && c.spot && c.spot.village === undefined && !c.game && !c.care) return corner ?? (c.spot.place === 'clinic' ? CLINICS[nearestClinic(c.spot)].name : PLACE_NAMES[c.spot.place]);
    const bridge = bridgeAt(c.x, c.z)?.bridge.id;
    if (bridge) return PLACE_NAMES[bridge];
    const plot = plotAt(c.x, c.z);
    if (plot) return clinicAt(c.x, c.z) ?? PLACE_NAMES[plot.place];
    const isle = groundsAt(c.x, c.z);
    if (isle) return isle.name;
    if (onLaughIsland(c.x, c.z)) return 'Last Laugh Island';
    if (c.x > CANYON.x0 && c.x < CANYON.x1 && c.z > CANYON.z0 && c.z < CANYON.z1) return PLACE_NAMES.canyon;
    if (c.z > 43 && c.x > -72 && c.x < 130) return PLACE_NAMES.beach;
    if (c.x < -165 || c.x > 150 || c.z < -219) return countryName(c.x, c.z);
    if (c.z > BRIDGE.z0 && Math.abs(c.x - BRIDGE.x) < 20) return c.z < BRIDGE.z1 - 3 ? PLACE_NAMES.bridge : PLACE_NAMES.island;
    if (c.z < -120) return PLACE_NAMES.forest;
    if (c.z > 43) return PLACE_NAMES.beach;
    if (inSquare(c.x, c.z)) return PLACE_NAMES.square;
    return 'Out in the streets';
  }

  /** What a character is up to, as the end of a sentence that starts "Rook is…". */
  describe(c: Character): string {
    if (c.arena) return this.arena.describe(c.arena);
    if (c.game) return c.game.doing;
    if (c.fallen) return `coming back to life at ${midSentence(CLINICS[c.fallen.clinic].name)}`;
    if (this.stands.of(c)) return this.stands.describe();
    if (c.voyage) return this.sea.describe(c.voyage);
    if (c.brawl) return this.brawls.describe(c.brawl);
    if (c.show) return `showing off ${oneOf(item(c.show.item))}`;
    if (c.care) return this.clinic.describe(c.care);
    if (c.sneak && !c.social) return this.scrapyard.describe(c.sneak);
    if (c.taming && !c.social) return this.wilds.describe(c.taming);
    if (c.run && !c.social) return this.runningTrack.describe(c.run);
    if (c.fun && !c.social) return this.fair.describe(c.fun);
    if (c.skating && !c.social) return this.skatepark.describe(c.skating);
    const { boardingHouse, guestHouse } = this.world;
    /** Beds that belong to the town. */
    const bedIn = (node = -1) => (node === boardingHouse ? `the miners' bunkhouse` : node === guestHouse ? 'the guest house' : '');
    const lodging = c.activity === 'home' && !c.spot ? bedIn(c.inside ? c.lastNode : c.route.at(-1)?.node) : '';
    if (lodging && !c.inside) return `walking to ${lodging}`;
    if (lodging) return `${c.asleep || c.abed ? 'asleep' : 'resting'} ${c.lastNode === guestHouse ? 'at' : 'in'} ${lodging}`;
    if (c.asleep && c.inside) return 'asleep at home';
    if (c.asleep) return 'heading home to sleep';
    if (c.ride && c.ride.line !== 'rail') return c.ride.phase === 'wait' ? `waiting for a sky ray ${BY_RAY[c.ride.to as RayStop]}` : `riding a sky ray ${BY_RAY[c.ride.to as RayStop]}`;
    if (c.ride?.phase === 'wait') return `waiting for the train ${BY_TRAIN[c.ride.to as RailStop]}`;
    if (c.ride) return `riding the train ${BY_TRAIN[c.ride.to as RailStop]}`;
    if (c.social) return { chat: 'chatting with', argue: 'arguing with' }[c.social.kind] + ' ' + this.characters[c.social.other].name;
    if (c.spot && this.world.camp.includes(c.spot)) {
      if (c.phase === 'going') return 'walking to the campfire';
      return `${c.abed ? 'asleep' : c.activity === 'home' ? 'resting' : 'sitting'} by the campfire`;
    }
    if (c.abed && c.inside) return 'asleep at home';
    if (c.spot?.village !== undefined) {
      const { where } = villages()[c.spot.village];
      return c.phase === 'going' ? `walking ${where.replace(/^in /, 'through ')}` : c.spot.chore ? `${c.spot.chore.doing} ${where}` : `${c.spot.sit ? 'sitting on a bench' : 'hanging around'} ${where}`;
    }
    const place = c.spot ? PLACE_NAMES[c.spot.place].replace(/^The/, 'the').replace(/^Town/, 'the town').replace(/^Outside/, 'outside') : '';
    if (c.phase === 'going' && c.pack && this.packs.carries(c)) return `carrying ${aPack(c.pack.goods)} to ${LANDS[c.pack.to].name}`;
    if (c.phase === 'going' && c.spot?.ride) return `off to ride ${RIDES[c.spot.ride].name}`;
    if (c.phase === 'going') return c.activity === 'home' && !c.homeless ? 'walking home' : `walking to ${place.replace('outside ', '')}`;
    switch (c.activity) {
      case 'fish': return `fishing ${place === 'the pier' ? 'off the pier' : c.spot?.place === 'island' ? `on ${PLACE_NAMES.island}` : 'from the beach'}`;
      case 'train': return 'training at the dojo';
      case 'mine': return 'mining up in the mountains';
      case 'chop': {
        const tree = c.spot?.tree;
        if (tree === undefined) return 'splitting logs in the forest';
        const what = theTree(this.woodland.trees[tree].wood);
        return this.woodland.stands(tree) ? `chopping at ${what}` : `watching ${what} come down`;
      }
      case 'work': return c.spot?.place === 'station' ? 'loading crates at the station' : 'working a market stall';
      case 'bank': return 'at the bank';
      case 'cook': return c.cooking ? `cooking ${aDish(c.cooking.name)}` : 'cooking in the kitchen';
      case 'eat': return `eating ${c.meal}`;
      case 'pack': {
        const p = c.packing ?? c.pack;
        if (c.spot?.place === 'depot') return p ? `tying up ${aPack(p.goods)} at the trade post` : 'at the trade post';
        return p ? `selling ${aPack(p.goods)} in ${place}` : `counting coins in ${place}`;
      }
      case 'sail': return c.spot?.place === 'depot' ? `tying up ${c.packing ? aPack(c.packing.goods) : 'a pack'} for the crossing` : 'waiting for a ship in the harbour';
      case 'ship': {
        const { yard } = this.sea;
        return yard.busy ? `building a ${HULLS[yard.type].name} at the shipyard` : yard.ready ? `waiting for ${yard.name} to be launched` : 'waiting for the next keel at the shipyard';
      }
      case 'heal': return c.spot?.bench ? 'grinding medicine at the clinic' : 'practising on a dummy at the clinic';
      case 'smith': return c.work ? `forging ${c.work.name}` : 'working at the forge';
      case 'shop': return 'shopping at the forge';
      case 'sneak': return 'waiting at the scrapyard';
      case 'tame': return `looking for creatures in ${place}`;
      case 'run': return 'warming up by the running track';
      case 'build': return this.time < c.cheerUntil ? `admiring ${place}` : `building ${this.projects.called}`;
      case 'ride': return 'at Whirligig Pier';
      case 'skate': return 'on the edge of the Deep End';
      case 'pray': return `praying to ${FAITHS[this.faithFor(c)].name}`;
      case 'explore': return 'waiting in the harbour for a ship that goes further than the map';
      case 'home': if (c.inside && c.phase === 'doing') return 'resting at home';
      // Without a home, and with no room by the fire, they rest where others hang around.
      // falls through
      case 'hangout': if (c.spot?.sit) return `sitting ${place.startsWith('outside') ? place : `in ${place}`}`;
        if (c.spot?.place === 'gladiator') return 'looking out to sea from the Gladiator Bridge';
        if (c.spot?.place === 'colosseum') return 'admiring the gate of the Colosseum';
        return !place || this.time - c.bornAt < 12 ? 'new in town' : place.startsWith('outside') ? `standing ${place}` : `hanging around ${place}`;
    }
  }

  profileOfUser(userId: string): CharacterProfile | null {
    const c = this.byUser.get(userId);
    return c ? this.profile(c.id) : null;
  }

  profile(id: number): CharacterProfile | null {
    const c = this.characters[id];
    if (!c) return null;
    this.settleStyle(c, false);
    const level = levelAt(c.xp);
    const known = (test: (bond: number) => boolean) => [...this.bonds[id]].filter(([, bond]) => test(bond)).map(([other]) => this.characters[other].name);
    return {
      id: c.id, userId: isTester(c) ? null : c.userId, name: c.name, age: this.time - c.bornAt,
      appearance: { ...c.appearance }, gear: { ...c.gear }, owned: [...c.owned], coins: c.coins, banked: c.banked, materials: { ...c.materials }, pack: c.pack && { ...c.pack }, tools: { ...c.tools }, makers: { ...c.makers },
      fed: this.time < c.fedUntil ? { boost: c.fed, left: c.fedUntil - this.time } : null,
      temperament: { ...c.temperament }, mobs: c.mobs.map((p) => ({ ...p })),
      level, xp: { have: Math.floor(c.xp - xpAt(level)), need: xpForNext(level) },
      skills: SKILLS.map((skill) => ({ skill, level: this.skill(c, skill), progress: (c.progress[skill] ?? 0) / minutesForNext(this.skill(c, skill)) })),
      activity: c.activity, now: `is ${this.describe(c)}`, asleep: c.asleep,
      sleepsIn: c.userId && !c.asleep ? Math.max(0, c.awakeUntil - this.time) : null,
      diary: c.diary.map((d) => ({ ago: this.time - d.at, text: d.text })).reverse(),
      friends: known((b) => b >= FRIENDS_AT), rivals: known((b) => b <= RIVALS_AT),
      bestArenaFinish: c.bestArenaFinish, medals: { ...c.medals }, fights: c.style, faith: c.faith && { id: c.faith, prayers: c.prayers },
    };
  }

  // --- Making people ------------------------------------------------------

  private makeCharacter(name: string, userId: string | null): Character {
    const r = this.r;
    const roll = () => between(r, -35, 35);
    const c: Character = {
      id: this.characters.length, name, userId, color: null, bornAt: this.time,
      appearance: withFeatures({
        skin: pick(r, SKIN_COLORS), head: pick(r, HEADS),
        hairColor: pick(r, r() < 0.12 ? DYED_HAIR_COLORS : HAIR_COLORS), topColor: pick(r, SHIRT_COLORS), legsColor: pick(r, TROUSER_COLORS),
      }),
      restyled: 0, gear: noGear(), owned: new Set(), chosen: new Set(),
      temperament: { bold: roll(), patient: roll(), kind: roll(), sociable: roll() },
      skills: {}, progress: {}, xp: 0, coins: 0, banked: 0, materials: {}, pack: null, packing: null, tools: {}, makers: {},
      x: 0, y: 0, z: 0, heading: 0, habit: r(), offX: 0, offZ: 0,
      walkSpeed: 0, walked: 0, style: 'box', stroll: between(r, 1.9, 2.6), pace: 1, hurry: 1, aside: 0, queues: false, toTrack: Infinity, looksAt: 0, moving: false,
      activity: 'home', phase: 'doing', ordered: false, resume: null, doingUntil: 0, nextResult: 0, laid: 0, laidFor: 0, split: 0, spot: null,
      route: [], lastNode: 0, baseX: 0, baseY: 0, baseZ: 0, home: pick(r, this.world.homes), homeless: userId !== null, inside: false, ride: null, abed: false, turnAt: Infinity,
      social: null, socialReadyAt: this.time + 6, awakeUntil: this.time + AWAKE_FOR, asleep: false, chat: SILENT, restedUntil: 0, cooking: null, work: null, meal: '', fed: 0, fedUntil: -Infinity, finds: [], show: null, cheerUntil: 0, stained: null, arena: null, game: null, voyage: null, bestArenaFinish: null, medals: { gold: 0, silver: 0, bronze: 0 }, faith: null, prayers: 0, calling: null, brawl: null, sneak: null, taming: null, mobs: [], summon: null, summonAt: 0, run: null, bestLap: 0, fun: null, skating: null, care: null, fallen: null, fightsWon: 0, fightsLost: 0, mobWins: 0, mobLosses: 0, diary: [],
    };
    this.hasten(c);
    this.characters.push(c);
    this.bonds.push(new Map());
    if (userId) this.byUser.set(userId, c);
    return c;
  }

  /** Residents already know each other: about a friend and a half and one rival each. */
  private settleOldScores() {
    const n = this.characters.length;
    if (n < 3) return;
    for (let i = 0; i < n * 1.25; i++) {
      const a = Math.floor(this.r() * n), b = Math.floor(this.r() * n);
      if (a !== b) this.setBond(a, b, i < n * 0.75 ? 3 + Math.floor(this.r() * 3) : RIVALS_AT);
    }
  }

  /** Residents have lived here a while: they start with some skill, some coins and a place to be. */
  private addResident(name: string) {
    const r = this.r;
    const c = this.makeCharacter(name, null);
    // The first of them live in the city, and those after them out in the country.
    c.home = this.settlers[c.id - CITY_FOLK] ?? c.home;
    c.homeless = !livesOut(c) && c.id % HOMELESS_ONE_IN === HOMELESS_ONE_IN - 1;
    const t = c.temperament;
    for (const k of Object.keys(t) as (keyof Temperament)[]) t[k] = between(r, -80, 80);
    for (const [s, lean] of [['Fishing', t.patient], ['Self-defense', t.bold], ['Toughness', t.bold], ['Mining', t.bold], ['Woodcutting', (t.bold - t.sociable) / 2], ['Stealth', -t.kind], ['Cooking', t.kind], ['Hauling', t.patient], ['Sailing', t.bold], ['Building', t.patient], ['Running', (t.bold + t.patient) / 2], ['Healing', t.kind], ['Taming', t.kind], ['Smithing', (t.bold + t.patient) / 2]] as const) {
      c.skills[s] = Math.floor(r() ** 2 * (50 + lean * 0.4));
      c.progress[s] = r() * minutesForNext(c.skills[s]!);
    }
    // From dice of their own, so that everybody else in town is still who they were before there was anything to explore.
    const own = makeRng(7001 + c.id);
    c.skills.Exploring = Math.floor(own() ** 2 * (50 + t.bold * 0.4));
    c.progress.Exploring = own() * minutesForNext(c.skills.Exploring);
    // Two in three believe in something.
    c.faith = own() < 0.67 ? pick(own, FAITH_IDS) : null;
    c.prayers = c.faith ? 1 + Math.floor(own() ** 2 * 30) : 0;
    c.xp = residentXp(c);
    this.hasten(c);
    this.settleStyle(c, false);
    // They have been round the town before.
    if (c.skills.Running! > 8) c.bestLap = (LAP / paceOf(c.skills.Running!)) * 1.08;
    for (const f of FISH) if (f.level <= c.skills.Fishing! && r() < 0.6) this.gather(c, f.name, 1 + Math.floor(r() * 5));
    // Something to trade, from whatever they did before.
    this.gather(c, 'pine-log', (c.id * 5) % 11);
    this.gather(c, 'stone', (c.id * 7) % 9);
    for (const id of ['copper', 'iron', 'silver', 'pine-log'] as const) if (MATERIALS[id].level <= c.skills.Smithing! && r() < 0.6) this.gather(c, id, 2 + Math.floor(r() * 6));
    c.coins = Math.floor(r() * 90);
    c.banked = Math.floor(r() * 400);
    // Some have had an animal for years.
    if (r() < 0.25) c.mobs.push(newMob(r, pick(r, ['sproutle', 'flurrit', 'croakle', 'cinderpug', 'pricklet', 'shardle', 'capling', 'kindlehen'] as const), Math.floor(r() * MOB_LOOKS), []));
    if (r() < 0.7) {
      const first = rollLoot(r);
      c.owned.add(first.id);
      wearIfBetter(c.gear, first);
    }
    const home = this.world.nodes[c.home];
    this.putAt(c, home.x, home.y, home.z, home.id);
    c.inside = true;
    this.choose(c);
    if (c.activity === 'home') c.doingUntil = between(r, 1, 40);
    // Start with the day already under way instead of fifty front doors opening at once.
    if (r() < 0.7 && c.activity !== 'home') this.skipWalk(c);
  }

  /** Puts someone where they were going. */
  private skipWalk(c: Character) {
    const end = c.route.at(-1);
    if (end) this.putAt(c, end.x, end.y, end.z, c.spot?.node ?? end.node);
    this.arrive(c);
  }

  // --- Keeping people while the town is off --------------------------------

  /** Seconds the town has been open, over all its runs. The hour, the season and the weather follow from it. */
  get age() { return this.time - this.opened; }

  /** Changes how long the town has existed, and with it the hour, the season and the weather. */
  skipTo(age: number) {
    this.opened = this.time - age;
    this.ahead = 0;
    this.season = seasonAt(age);
    this.weather = weatherKindAt(age);
  }

  /** For the admin page: shows the town in another season, weather or hour. The people don't notice, and it isn't saved. Null goes back. */
  visit(want: Parameters<typeof findAge>[0] | null) {
    const real = this.age - this.ahead, age = want ? findAge(want, this.age) : real;
    this.skipTo(age);
    this.ahead = age - real;
  }
  get isVisiting() { return this.ahead !== 0; }

  /** What to keep of someone, and the name to keep it under. */
  save(id: number): { key: string; data: SavedCharacter } {
    const c = this.characters[id];
    const bonds = Object.fromEntries([...this.bonds[id]].filter(([other, bond]) => bond && !isTester(this.characters[other])).map(([other, bond]) => [keyOf(this.characters[other]), bond]));
    return { key: keyOf(c), data: pack(c, this.opened + this.ahead, this.time, bonds) };
  }

  /** What to keep of the town itself. */
  saveTown(): SavedTown {
    return { age: Math.round(this.age - this.ahead), fleet: this.sea.save(), forge: { shelf: [...this.forge.shelf], rack: [...this.forge.rack] }, projects: this.projects.save() };
  }

  /** Puts the town back as it was. Call this before `restore`, so that people find everything where they left it. */
  restoreTown({ age = 0, fleet, forge, projects }: Partial<SavedTown>) {
    this.skipTo(age);
    if (fleet) this.sea.restore(fleet);
    if (forge) this.forge.restore(forge);
    if (projects) this.projects.restore(projects);
  }

  /** Whoever is saved under a key. */
  private byKey(key: string): Character | undefined { return this.byUser.get(key) ?? this.characters.find((c) => !c.userId && keyOf(c) === key); }

  /**
   * Brings everyone back who was saved, busy with what they were doing. For a town that has only just been made.
   * Residents take up the life of the resident who has their name now.
   */
  restore(saves: ReadonlyMap<string, Partial<SavedCharacter>>, age = this.age) {
    // Should the age have been lost, then nobody can have been born later than now.
    for (const { bornAt } of saves.values()) age = Math.max(age, bornAt ?? 0);
    this.skipTo(age);
    const byKey = new Map(this.characters.map((c) => [keyOf(c), c]));
    const back: [Character, Partial<SavedCharacter>][] = [];
    for (const [key, saved] of saves) {
      let c = byKey.get(key);
      if (!c) {
        // A resident from before the town had fewer of them.
        if (key.startsWith('resident:')) continue;
        byKey.set(key, (c = this.makeCharacter(saved.name ?? key, key)));
      }
      back.push([c, saved]);
    }
    for (const [c, saved] of back) {
      const before = c.home;
      const { activity, ordered } = unpack(c, saved, this.opened);
      this.hasten(c);
      this.settleStyle(c, false);
      // Residents live where this town puts them, and players wherever they moved.
      if (!c.userId || ![this.world.homes, this.world.villageHomes].some((all) => all.includes(c.home))) c.home = before;
      if (c.userId) c.homeless = this.time - c.bornAt <= HOUSE_AFTER;
      this.release(c);
      const home = this.world.nodes[c.home];
      this.putAt(c, home.x, home.y, home.z, home.id);
      c.activity = 'home';
      if ((activity !== 'home' || c.homeless) && !c.asleep) this.assign(c, activity, ordered);
      c.ordered = ordered && !c.asleep;
      this.skipWalk(c);
      // What they felt when the town closed, and nothing they were made with.
      for (const other of this.bonds[c.id].keys()) this.bonds[other].delete(c.id);
      this.bonds[c.id].clear();
    }
    for (const [c, saved] of back) for (const [key, bond] of Object.entries(saved.bonds ?? {})) {
      const other = byKey.get(key);
      if (other && other !== c) this.setBond(c.id, other.id, bond);
    }
    // In the middle of the night, those who should be in bed are there already.
    this.mindTheHour();
    if (this.night) for (const c of this.characters) {
      if (c.turnAt < Infinity) c.turnAt = this.time;
      this.bedsLeft = 1;
      if (!this.wantsBed(c) || !this.hasBed(c)) continue;
      this.goToBed(c);
      this.skipWalk(c);
    }
  }
}

const CHATS = ['are swapping gossip', 'are getting along', 'are comparing hats', 'are discussing fish'];

/** How much likelier each thing is for those who stay up. */
const AT_NIGHT: Record<Activity, number> = { fish: 1, train: 0.4, work: 0.3, home: 0.3, bank: 0.2, hangout: 1.6, chop: 0.3, mine: 0.2, sneak: 1.4, tame: 0.4, cook: 0.4, eat: 0.5, pack: 0.3, sail: 0, ship: 0.3, run: 0.3, heal: 0.6, smith: 0.4, shop: 0.1, build: 0.4, ride: 0.9, skate: 0.9, explore: 0, pray: 0.2 };

/** Reads after "found a top hat". */
const HIDING_PLACES = ['up in a tree', "in a bird's nest", 'inside a hollow trunk'];
/** Small things that go wrong in the forest. */
const MISHAPS = ['woke up a very angry owl', 'was hit on the head by a pine cone', 'lost their lunch to a squirrel', 'got sap in their hair'];

/** What medics get up to between two rescues. */
const PRACTICE = ['bandaged a dummy from head to foot', 'told a practice dummy that it would be fine', "set a practice dummy's leg, the wrong way round at first", 'mixed a cough syrup that glows'];

const theTree = (wood: WoodId) => (wood === 'elder' ? 'the elder tree' : `${article(WOODS[wood].name)} ${WOODS[wood].name}`);

/** What a new level makes possible, to go with the news of it. */
const opens = (s: Skill, level: number) => {
  const wood = s === 'Woodcutting' && woodAt(level);
  if (wood) return ` and can now cut ${WOODS[wood].name}`;
  const goods = s === 'Hauling' && GOODS_IDS.find((id) => GOODS[id].level === level);
  return goods ? ` and can now tie up ${aPack(goods)}` : '';
};

/** Things people do in passing, before going back to what they were told to do. */
const isErrand = (a: Activity) => a === 'bank' || a === 'eat' || a === 'shop' || a === 'ride' || a === 'skate' || a === 'pray';

/** Something that the town could build with. */
const hasSupplies = (c: Character) => !!c.materials.stone || !!c.materials['pine-log'] || !!c.materials['birch-log'];

/** Seconds that a line on the ticker takes from one side of the screen to the other. */
const CROSSING = 20;
/** Everyday things, the first to be forgotten in a diary. */
const MINOR = new Set<GameEvent['kind']>(['catch', 'dig', 'timber', 'bank', 'dish', 'meal', 'pack', 'deliver', 'run', 'forge', 'shop', 'ride', 'skate', 'pray']);

/** How much people like each ride. */
const APPEAL: Record<RideId, number> = { coaster: 1, wheel: 0.4, carousel: 0.32 };
/** Minutes in line that put residents off. */
const LONG_LINE = 3;
/** The share of those hanging around who do it at Whirligig Pier, and the chance that a resident goes on another ride. */
const TO_PARK = 0.12, ONCE_MORE = 0.45;
/** The share who go for a walk to Arena Island by day, or stop on the bridge there, how many of the best places they choose from, and the share who go on from the bridge to the island. */
const TO_BRIDGE = 0.24, VIEWS = 9, ONWARDS = 0.5;
/** It is a long way out into the wild, and nobody wants to miss anything there. */
const EAGER = 1.7;
/** Where a train takes them, as the end of a sentence. */
const BY_TRAIN: Record<RailStop, string> = { town: 'back to town', barley: 'out to Barleywick', mountain: 'up into the mountains', pool: 'out to the Deep End', salt: 'out to Saltmere' };
const BY_RAY: Record<RayStop, string> = { roost: 'back to town', lake: 'to Last Laugh Island', forsnow: 'back to town', snow: 'to the Snowfields', forred: 'back to town', red: 'to the Red Lands', fordunes: 'back to town', dunes: 'to the Dunes' };
/** Where people wait for trains and sky rays. */
const STATIONS = { town: PLACE_NAMES.station, barley: 'Barleywick station', mountain: 'The mountain station', pool: 'The Deep End station', salt: 'Saltmere station', roost: PLACE_NAMES.roost, lake: 'The frozen lake, Last Laugh Island', forsnow: 'The ray meadow', forred: 'The ray meadow', fordunes: 'The ray meadow', snow: 'The ray perch in the Snowfields', red: 'The ray perch in the Red Lands', dunes: 'The ray perch by the Dunes' };

/** Asleep where everybody can see them. */
export const sleepsRough = (c: Character) => c.abed && c.phase === 'doing' && !c.inside;

/** On a bench, a log or the edge of the fountain. */
export const isSeated = (c: Character) => c.phase === 'doing' && !!c.spot?.sit;
/** Has something to do where they stand, rather than walking somewhere or passing the time. */
const isBusy = (c: Character) => c.phase === 'doing' && c.activity !== 'hangout';
/** How quickly two people fall out, from -1 for two gentle souls to 1 for two hotheads. */
const heatBetween = ({ temperament: a }: Character, { temperament: b }: Character) => (a.bold + b.bold - a.kind - b.kind) / 400;

/** How far to step forward, and how far round to turn, for the cameras to see someone who is showing something off. */
function makeRoom({ sit, place, z, heading }: Spot): { ahead: number; turn: number } | null {
  // Nobody can stand up through a bench.
  if (sit) return { ahead: 0.75, turn: 0 };
  // Out from under the awning of a stall, with their back to it.
  if (place === 'market') return { ahead: -1.2, turn: Math.PI };
  // Out from under the roof of the platform, by whichever side is nearer.
  if (place === 'station') return z > (PLATFORM.z0 + PLATFORM.z1) / 2 ? { ahead: 0.75, turn: 0 } : { ahead: -0.75, turn: Math.PI };
  // A training dummy would hide them, and so would the wall of the bank, a rock or the forge behind its counter.
  if (place === 'dojo' || place === 'mine' || place === 'bank' || (place === 'forge' && heading === Math.PI)) return { ahead: 0, turn: Math.PI };
  return null;
}

const coins = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'coin' : 'coins'}`;

/** The game that a command joins, if it is for one. */
/** The battle or the game that this command enters. Contests are joined by doing what they are about. */
const eventOf = (command: string) => EVENTS.find((e): e is ArenaEvent | GameEventDef => e.kind !== 'contest' && e.command === `!${command}`);

const activityOf = (e: OpenEvent | null): Activity | null => (e?.def.kind === 'contest' ? e.def.activity : null);

export const personRef = (c: Character): PersonRef => ({ id: c.id, name: c.name, player: c.userId !== null });

/** Points beside the fountain to walk through, if the straight line would go through the water. */
function aroundFountain(a: { x: number; z: number }, b: { x: number; z: number }, detours = 3): { x: number; z: number }[] {
  const dx = b.x - a.x, dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  if (len2 < 0.01 || !detours) return [];
  const t = Math.max(0, Math.min(1, ((FOUNTAIN.x - a.x) * dx + (FOUNTAIN.z - a.z) * dz) / len2));
  const px = a.x + dx * t - FOUNTAIN.x, pz = a.z + dz * t - FOUNTAIN.z;
  const d = Math.hypot(px, pz);
  // Whoever sits on the rim starts or ends there, and only has to stay off the water in between.
  if (d > FOUNTAIN.r + 0.3 || t === 0 || t === 1) return [];
  const [nx, nz] = d > 0.05 ? [px / d, pz / d] : [-dz / Math.sqrt(len2), dx / Math.sqrt(len2)];
  const via = { x: FOUNTAIN.x + nx * (FOUNTAIN.r + 1.6), z: FOUNTAIN.z + nz * (FOUNTAIN.r + 1.6) };
  return [...aroundFountain(a, via, detours - 1), via, ...aroundFountain(via, b, detours - 1)];
}
