import type { FaithId } from './faiths';
import type { Activity } from './people';

/** Commands are only things for a character to go and do, never how to feel or behave. */
export type CommandName =
  | 'birth' | 'fish' | 'train' | 'work' | 'bank' | 'home' | 'sneak' | 'cook' | 'eat' | 'pack' | 'sail' | 'ship' | 'heal'
  | 'mine' | 'chop' | 'smith' | 'shop' | 'build' | 'explore' | 'arena' | 'melee' | 'duel' | 'defend'
  | 'hide' | 'cheese' | 'ice' | 'chairs' | 'tomato'
  | 'run' | 'race' | 'tame' | 'paintball' | 'bulls' | 'gauntlet'
  | 'statues'
  | 'pull'
  | 'triathlon'
  | 'shred'
  | 'cookoff'
  | 'ride' | 'skate'
  | 'pray';

export interface CommandInfo {
  /** False while the engine has nothing for it yet. Don't show those to viewers. */
  ready: boolean;
  /** What the character sets off to do, if anything. */
  activity: Activity | null;
  help: string;
}

export const COMMANDS: Record<CommandName, CommandInfo> = {
  birth: { ready: true, activity: null, help: 'Join the town' },
  fish: { ready: true, activity: 'fish', help: 'Catch fish, find loot' },
  train: { ready: true, activity: 'train', help: 'Get tougher at the dojo' },
  work: { ready: true, activity: 'work', help: 'Earn coins' },
  bank: { ready: true, activity: 'bank', help: 'Put the coins you carry in the bank, then carry on' },
  sneak: { ready: true, activity: 'sneak', help: 'Creep past the scrapyard dog, bring out coins and loot' },
  home: { ready: true, activity: 'home', help: 'Rest, then learn faster for a while' },
  cook: { ready: true, activity: 'cook', help: 'Cook what you caught' },
  eat: { ready: true, activity: 'eat', help: 'Have a meal to learn faster, then carry on' },
  pack: { ready: true, activity: 'pack', help: 'Pack up what you gathered, sell it in a far-off land' },
  sail: { ready: true, activity: 'sail', help: 'Join a crew, take a pack overseas and fight off whatever comes' },
  ship: { ready: true, activity: 'ship', help: 'Help build the next ship at the shipyard' },
  heal: { ready: true, activity: 'heal', help: 'Be a medic: run out with a stretcher when somebody is knocked out' },
  mine: { ready: true, activity: 'mine', help: 'Take the train to the mountains and dig for ore and gems' },
  chop: { ready: true, activity: 'chop', help: 'Fell trees in the forest, find loot' },
  tame: { ready: true, activity: 'tame', help: 'Go out to the woods, the mountains, the dunes or faraway islands and make friends with magic creatures. Each landscape has its own. Some come along in an orb, to help at work and in battles' },
  smith: { ready: true, activity: 'smith', help: 'Forge ore and logs into weapons, armor and tools' },
  shop: { ready: true, activity: 'shop', help: 'Buy a better tool or armor at the forge, then carry on' },
  build: { ready: true, activity: 'build', help: 'Give your logs and stone to what the town is building' },
  explore: { ready: true, activity: 'explore', help: 'Sail past the edge of the map, and put your name on whatever you find there first' },
  arena: { ready: true, activity: null, help: 'Fight in the next arena battle' },
  melee: { ready: true, activity: null, help: 'Grab a weapon and fight everybody in the middle of the Colosseum' },
  duel: { ready: true, activity: null, help: 'Fight one against one in the Colosseum. Winners go on to the final' },
  defend: { ready: true, activity: null, help: 'Fight the beast when it attacks the town' },
  hide: { ready: true, activity: null, help: 'Play the next hide and seek' },
  cheese: { ready: true, activity: null, help: 'Chase the cheese down the mountain' },
  ice: { ready: true, activity: null, help: 'Go out on the thin ice. The last one dry wins' },
  chairs: { ready: true, activity: null, help: 'Play the next musical chairs' },
  tomato: { ready: true, activity: null, help: 'Throw tomatoes at everybody in the square. In summer it is water balloons (!balloon), in winter snowballs (!snowball)' },
  run: { ready: true, activity: 'run', help: 'Run laps round the town, and get everywhere faster' },
  race: { ready: true, activity: null, help: 'Run in the next town race' },
  paintball: { ready: true, activity: null, help: 'Join a team for the next paintball. One hit and you are out' },
  ride: { ready: true, activity: 'ride', help: 'Ride the rollercoaster at Whirligig Pier, then carry on' },
  bulls: { ready: true, activity: null, help: 'Run from the bulls, all the way through town' },
  gauntlet: { ready: true, activity: null, help: 'Run the obstacle course at Wallop Bay' },
  skate: { ready: true, activity: 'skate', help: 'Skate a few rounds in the Deep End, then carry on' },
  pray: { ready: true, activity: 'pray', help: 'Choose your faith: !pray helix, !pray duck or !pray cheese. Walk to its shrine and wear its colors, then carry on' },
  shred: { ready: true, activity: null, help: 'Drop into the Deep End, and be the last one still on a skateboard' },
  cookoff: { ready: true, activity: null, help: 'Cook for your team in the Gorgon\u2019s Kitchen, and hide when the chef looks' },
  statues: { ready: true, activity: null, help: 'Creep up on the giant scarecrow, and freeze when it looks' },
  triathlon: { ready: true, activity: null, help: 'Swim, ride and run in the next triathlon' },
  pull: { ready: true, activity: null, help: 'Pull in the next tug of war, or go over the edge of the canyon' },
};

/** What one viewer said since the last tick, already read and understood by the chat code. */
export interface ChatInput {
  /** The viewer's Twitch user id. It stays the same when they change their name, so characters are stored under it. */
  userId: string;
  name: string;
  /** Their chat colour, such as "#1e90ff", or null. */
  color: string | null;
  /** Their latest command, or null for ordinary talk. Ordinary talk still wakes a sleeping character. */
  command: CommandName | null;
  /** What they want to pray to, if they said so: "!pray duck". */
  faith?: FaithId | null;
}

/** A code from the player website that somebody typed in chat, to show that a character there is theirs. */
export interface TypedCode {
  code: string;
  userId: string;
}

/** Anywhere chat can come from: Twitch, or the pretend chat used for testing. */
export interface ChatSource {
  start(): void | Promise<void>;
  stop(): void;
  /** Everyone who spoke since the last call, at most one entry per viewer. The engine calls this once per tick. */
  drain(): ChatInput[];
}
