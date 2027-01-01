import { COMMANDS, FAITHS, faithCalled, type CommandName, type FaithId } from '../shared';

/** Other words people will naturally try. */
const ALIASES: Record<string, CommandName> = {
  born: 'birth', spawn: 'birth',
  fishing: 'fish',
  mining: 'mine', dig: 'mine', digging: 'mine',
  wood: 'chop', woodcut: 'chop', chopping: 'chop',
  dojo: 'train', training: 'train',
  cooking: 'cook', kitchen: 'cook',
  food: 'eat', eating: 'eat', meal: 'eat',
  smithing: 'smith', forge: 'smith', blacksmith: 'smith', anvil: 'smith',
  buy: 'shop', shopping: 'shop',
  building: 'build', craft: 'build',
  job: 'work', working: 'work',
  deposit: 'bank', banking: 'bank',
  adventure: 'explore', exploring: 'explore',
  taming: 'tame', pet: 'tame', pets: 'tame', mob: 'tame', mobs: 'tame', wilds: 'tame', catch: 'tame',
  stealth: 'sneak', sneaking: 'sneak', scrapyard: 'sneak',
  packs: 'pack', packing: 'pack', haul: 'pack', hauling: 'pack', deliver: 'pack', delivery: 'pack',
  sailing: 'sail', voyage: 'sail', crew: 'sail', sea: 'sail', harbour: 'sail', harbor: 'sail', party: 'sail',
  ships: 'ship', shipyard: 'ship', shipbuild: 'ship', shipbuilding: 'ship', boat: 'ship',
  healing: 'heal', medic: 'heal', doctor: 'heal', nurse: 'heal', clinic: 'heal', heals: 'heal',
  sleep: 'home', rest: 'home',
  fight: 'arena',
  duels: 'duel', duelcup: 'duel', cup: 'duel', tournament: 'duel', tourney: 'duel', tournement: 'duel',
  ffa: 'melee', freeforall: 'melee', grandmelee: 'melee', mele: 'melee', meele: 'melee', gladiator: 'melee', gladiators: 'melee', colosseum: 'melee', coliseum: 'melee',
  paint: 'paintball', paintballs: 'paintball', paintballing: 'paintball', splat: 'paintball', splatter: 'paintball',
  running: 'run', jog: 'run', jogging: 'run', lap: 'run', laps: 'run', track: 'run', racing: 'race', marathon: 'race',
  rides: 'ride', riding: 'ride', coaster: 'ride', rollercoaster: 'ride', park: 'ride', themepark: 'ride', amusementpark: 'ride', carousel: 'ride', ferriswheel: 'ride', whirligig: 'ride', fair: 'ride',
  bull: 'bulls', bullrun: 'bulls', stampede: 'bulls',
  gauntlets: 'gauntlet', gantlet: 'gauntlet', guantlet: 'gauntlet', obstacle: 'gauntlet', obstacles: 'gauntlet', wallop: 'gauntlet',
  tomatoes: 'tomato', tomatina: 'tomato', tomatofight: 'tomato',
  // What the same fight is called in summer and in winter.
  balloon: 'tomato', balloons: 'tomato', waterballoon: 'tomato', waterballoons: 'tomato', waterfight: 'tomato', baloon: 'tomato', baloons: 'tomato', waterbaloon: 'tomato', waterbaloons: 'tomato',
  snowball: 'tomato', snowballs: 'tomato', snowballfight: 'tomato', snowfight: 'tomato', snow: 'tomato',
  defence: 'defend', defense: 'defend', beast: 'defend',
  tri: 'triathlon', triathalon: 'triathlon', triatlon: 'triathlon', triathlete: 'triathlon', ironman: 'triathlon', swim: 'triathlon', bike: 'triathlon', cycle: 'triathlon',
  skating: 'skate', skateboard: 'skate', skateboarding: 'skate', skatepark: 'skate', sk8: 'skate', deepend: 'skate',
  shredding: 'shred', bigshred: 'shred', shredder: 'shred', halfpipe: 'shred',
  gorgon: 'cookoff', ramsay: 'cookoff', gordon: 'cookoff', gorgonramsay: 'cookoff', medusa: 'cookoff', cookingevent: 'cookoff', cookout: 'cookoff', masterchef: 'cookoff', bakeoff: 'cookoff',
  praying: 'pray', prayer: 'pray', prayers: 'pray', worship: 'pray', worshipping: 'pray', worshiping: 'pray', shrine: 'pray', faith: 'pray', religion: 'pray', god: 'pray',
  statue: 'statues', scarecrow: 'statues', freeze: 'statues',
};

const LOOKUP = new Map<string, CommandName>([
  // "!duck" means the same as "!pray duck". Commands come later in this list, so "!cheese" stays the cheese roll.
  ...Object.values(FAITHS).flatMap((f) => f.words.map((w) => [w, 'pray'] as const)),
  ...Object.entries(ALIASES),
  ...(Object.keys(COMMANDS) as CommandName[]).map((name) => [name, name] as const),
]);

/**
 * Invisible characters. Some chat apps add one to get around Twitch's block on sending the
 * same message twice, so "!fish" sent again would otherwise not be recognized.
 */
const INVISIBLE = /[\p{Cf}\p{Cc}\u034f\u{e0000}-\u{e0fff}]/gu;

const cleaned = (text: string) => text.replace(INVISIBLE, '').normalize('NFKC').trimStart();

/**
 * Finds the command in a chat message, or null if it is just talk. A command has to come
 * first ("!fish please" counts, "try !fish" does not), so people can talk about commands
 * without setting them off. Capitals, a space after the "!" and full-width "！" are all fine.
 */
export function parseCommand(text: string): CommandName | null {
  const word = /^!+\s*([a-z]+)(?![\p{L}\p{N}_])/iu.exec(cleaned(text))?.[1];
  return (word && LOOKUP.get(word.toLowerCase())) || null;
}

/** What somebody wants to pray to, in a message like "!pray duck", "!worship the helix fossil" or "!helix". */
export const parseFaith = (text: string): FaithId | null => faithCalled(cleaned(text));

/** The code in a message like "!sheet 482913", with which a viewer opens their character on the player website. */
export function parsePageCode(text: string): string | null {
  const [, start, end] = /^!+\s*sheet\s*(\d{3})[\s-]?(\d{3})(?!\d)/i.exec(cleaned(text)) ?? [];
  return start && end ? start + end : null;
}
