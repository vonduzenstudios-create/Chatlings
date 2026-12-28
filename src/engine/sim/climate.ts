/**
 * Time of day, seasons and weather. All of it follows from the town's age and nothing else, so it carries on
 * after a restart without being saved, and the stream page and the town program agree without being told.
 */

/** Seconds of game time in one day. */
export const DAY_LENGTH = 16 * 60;
/**
 * A season lasts 2 hours and 40 minutes, a year 10 hours and 40 minutes. A town that never stops is then exactly one
 * season further at the same hour of the next real day, so whoever only watches in the evening sees all four.
 */
export const SEASON_DAYS = 10;

export const SEASONS = ['spring', 'summer', 'fall', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

/** The town opened on a summer morning. A new day begins at 6:00. */
const OPENED = SEASON_DAYS + 0.36;
/** How much of a day is light, from 6:00 to 20:00. */
const DAYLIGHT: Record<Season, number> = { spring: 0.7, summer: 0.74, fall: 0.68, winter: 0.62 };

const dayAt = (age: number) => OPENED + age / DAY_LENGTH;
/** 0 to 4. Whole numbers are the first morning of spring, summer, fall and winter. */
export const yearAt = (age: number) => (dayAt(age) / SEASON_DAYS) % 4;
export const seasonAt = (age: number): Season => SEASONS[Math.floor(yearAt(age))];
/** Which day of its season it is, from 1. */
export const dayOfSeason = (age: number) => 1 + (Math.floor(dayAt(age)) % SEASON_DAYS);

/** Time of day: 0 is midnight, 0.5 is noon. Nights pass quicker than days, most of all in summer. */
export function dayTimeAt(age: number): number {
  const u = dayAt(age) % 1;
  const day = DAYLIGHT[seasonAt(age)], from = 0.25, to = 20 / 24;
  return u < day ? from + (u / day) * (to - from) : (to + ((u - day) / (1 - day)) * (1 - to + from)) % 1;
}

// --- Weather ----------------------------------------------------------------

/** Every number runs from 0 to 1. */
export interface Weather {
  cloud: number;
  rain: number;
  snow: number;
  wind: number;
  fog: number;
  /** How often lightning strikes. */
  storm: number;
}

const make = (w: Partial<Weather>): Weather => ({ cloud: 0, rain: 0, snow: 0, wind: 0.15, fog: 0, storm: 0, ...w });

/** `name` is for the screen. `news` goes on the ticker, in two parts: who, and what. `talk` is what two people do about it. */
const KINDS = {
  clear: { name: 'Clear', is: make({}), news: ['The sky', 'has cleared'], talk: 'are agreeing that it is nice out' },
  cloudy: { name: 'Cloudy', is: make({ cloud: 0.7, wind: 0.25 }), news: ['Clouds', 'have moved in'], talk: 'are looking at the clouds' },
  windy: { name: 'Windy', is: make({ cloud: 0.35, wind: 0.85 }), news: ['A strong wind', 'has picked up'], talk: 'are shouting over the wind' },
  fog: { name: 'Fog', is: make({ cloud: 0.55, wind: 0, fog: 1 }), news: ['Fog', 'has rolled in from the sea'], talk: 'are wondering who else is out in this fog' },
  shower: { name: 'Rain', is: make({ cloud: 0.8, rain: 0.55, wind: 0.35 }), news: ['Rain', 'is falling on the town'], talk: 'are complaining about the rain' },
  thunder: { name: 'Thunderstorm', is: make({ cloud: 1, rain: 1, wind: 0.8, storm: 1, fog: 0.15 }), news: ['A thunderstorm', 'has reached the town'], talk: 'are pretending not to mind the thunder' },
  snow: { name: 'Snow', is: make({ cloud: 0.75, snow: 0.55, wind: 0.2, fog: 0.1 }), news: ['Snow', 'is falling on the town'], talk: 'are talking about the snow' },
  blizzard: { name: 'Blizzard', is: make({ cloud: 1, snow: 1, wind: 1, fog: 0.5 }), news: ['A blizzard', 'has hit the town'], talk: 'are discussing the blizzard, in the blizzard' },
} as const satisfies Record<string, { name: string; is: Weather; news: [string, string]; talk: string }>;
export type WeatherKind = keyof typeof KINDS;
export const WEATHER_KINDS = Object.keys(KINDS) as WeatherKind[];
export const aboutWeather = (kind: WeatherKind) => KINDS[kind];

/** How likely each is, next to the others. */
const CHANCES: Record<Season, Partial<Record<WeatherKind, number>>> = {
  spring: { clear: 4.5, cloudy: 2, windy: 0.7, shower: 2.5, fog: 0.8 },
  summer: { clear: 6, cloudy: 1.8, shower: 0.9, thunder: 1.2 },
  fall: { clear: 3.2, cloudy: 2, windy: 2, shower: 2, fog: 1.1, thunder: 0.3 },
  winter: { clear: 3, cloudy: 1.8, snow: 3.6, blizzard: 0.9, fog: 0.4 },
};
/** Hard to see through, so never two of them in a row. */
const HARSH = new Set<WeatherKind>(['fog', 'thunder', 'blizzard']);
/** Seconds between two rolls of the dice, and how long the new weather takes to arrive. */
const SPELL = 300;
const TURN = 45;

/** A number from 0 to 1 that is always the same for the same two whole numbers. */
function chance(n: number, salt: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

function roll(spell: number): WeatherKind {
  const odds = Object.entries(CHANCES[seasonAt(Math.max(0, spell * SPELL))]) as [WeatherKind, number][];
  let left = chance(spell, 1) * odds.reduce((sum, [, w]) => sum + w, 0);
  for (const [kind, w] of odds) if ((left -= w) < 0) return kind;
  return 'clear';
}
function kindOf(spell: number): WeatherKind {
  const kind = roll(spell);
  return HARSH.has(kind) && HARSH.has(roll(spell - 1)) ? 'cloudy' : kind;
}

/** What anyone looking up would call the weather: rain, snow and fog from when they first show until they are as good as gone. */
export function weatherKindAt(age: number): WeatherKind {
  const spell = Math.floor(age / SPELL), t = (age - spell * SPELL) / TURN;
  const now = kindOf(spell);
  if (t >= 0.88) return now;
  const before = kindOf(spell - 1), was: Weather = KINDS[before].is, is: Weather = KINDS[now].is;
  const falls = (w: Weather) => Math.max(w.rain, w.snow, w.fog) > 0.2;
  return t < 0.18 || (falls(was) && !falls(is)) ? before : now;
}

export function weatherAt(age: number): Weather {
  const spell = Math.floor(age / SPELL);
  const now = KINDS[kindOf(spell)].is;
  const t = (age - spell * SPELL) / TURN;
  if (t >= 1) return now;
  const before = KINDS[kindOf(spell - 1)].is, k = t * t * (3 - 2 * t);
  const out = { ...now };
  for (const key of Object.keys(out) as (keyof Weather)[]) out[key] = before[key] + (now[key] - before[key]) * k;
  return out;
}

// --- What the weather leaves behind ------------------------------------------

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** How wet the ground is. It dries within about four minutes. */
export function wetnessAt(age: number): number {
  let wet = 0;
  for (let ago = 0; ago < 240; ago += 10) wet = Math.max(wet, weatherAt(age - ago).rain * 1.6 * (1 - ago / 240));
  // Snow that melts leaves everything wet as well.
  const thaw = yearAt(age);
  return clamp(Math.max(wet, thaw < 0.12 ? 0.7 * (1 - thaw / 0.12) : 0));
}

/** How much snow lies: always some in winter, and more after a fall. */
export function snowCoverAt(age: number): number {
  const year = yearAt(age);
  const settled = year >= 3 ? 0.62 * clamp((year - 3) / 0.05) : 0.62 * clamp(1 - year / 0.08);
  if (!settled) return 0;
  let fallen = 0;
  for (let ago = 0; ago < 1200; ago += 20) fallen += (weatherAt(age - ago).snow * (1 - ago / 1200)) / 9;
  return clamp(settled + 0.38 * clamp(fallen) * clamp(settled * 2));
}

const STRIKE_EVERY = 9;
/** When lightning strikes between two ages of the town. Never more often than every few seconds, so the screen can't flicker. */
export function strikesBetween(from: number, to: number): number[] {
  const out: number[] = [];
  // After a jump, don't make up for what was missed.
  if (to - from > 60) return out;
  for (let n = Math.floor(from / STRIKE_EVERY); n * STRIKE_EVERY < to; n++) {
    const at = (n + 0.5 * chance(n, 2)) * STRIKE_EVERY;
    if (at >= from && at < to && chance(n, 3) < weatherAt(at).storm * 0.6) out.push(at);
  }
  return out;
}

/** The first age after `from` that has the season, weather and hour asked for. For trying things out. */
export function findAge(want: { season?: Season; weather?: WeatherKind; hour?: number }, from = 0): number {
  const year = DAY_LENGTH * SEASON_DAYS * 4;
  for (let age = from; age < from + year * 6; age += 10) {
    if (want.season && seasonAt(age) !== want.season) continue;
    // Let the season and the weather settle in first.
    if (want.season && dayOfSeason(age) < 4) continue;
    if (want.weather && (weatherKindAt(age) !== want.weather || age % SPELL < TURN + 60)) continue;
    if (want.hour !== undefined && Math.abs(dayTimeAt(age) * 24 - want.hour) > 0.3) continue;
    return age;
  }
  return from;
}
