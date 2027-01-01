import type { BiomeId } from './mobs';

/** The shape of the town. Everything is in metres; +x is east, +z is south (towards the sea), +y is up. */

export interface Vec3 { x: number; y: number; z: number }

/** One model standing somewhere. `model` is an id from src/models/catalogue.ts. */
export interface Placement extends Vec3 {
  model: string;
  /** Turn around the vertical axis. At 0 the front faces +z, at Math.PI / 2 it faces +x. */
  yaw: number;
  scale: number;
  /** For variety in colours and details. The same seed always looks the same. */
  seed: number;
  /** How far it leans over, and which way, for things on a slope. See PlaceOptions in models.ts. */
  tilt?: number;
  tips?: number;
}

export type PlaceId = 'village' | 'pier' | 'beach' | 'dojo' | 'market' | 'station' | 'square' | 'tavern' | 'bank'
  | 'forest' | 'mine' | 'kitchen' | 'scrapyard' | 'harbour' | 'shipyard' | 'depot' | 'saltmere' | 'barleywick' | 'track' | 'clinic' | 'forge' | 'crowfield' | 'splatter' | 'pit'
  /** Where the town builds together, and the island at the end of the bridge. */
  | 'guesthouse' | 'bridge' | 'island' | 'watchtower' | 'library' | 'skytower'
  /** The amusement park. */
  | 'park'
  /** Where the buses to events out of town leave, and the green with the giant gramophone. */
  | 'busstation' | 'green'
  /** The cable car, and the lake in the mountains that it goes to. */
  | 'cablecar' | 'crown'
  /** The other cable car, and the mountain with the castle that it goes to. */
  | 'cheeselift' | 'cheese'
  /** The obstacle course on the coast in the west. */
  | 'gauntlet'
  /** Where the bull run ends. */
  | 'bullring'
  /** The triathlon: where people swim, and where they jump and leave their bikes. */
  | 'whalebay' | 'bikeyard'
  /** Where the sky rays leave, and the country where each family of magic creatures lives, wherever that is. */
  | 'roost' | BiomeId
  /** The skatepark in a drained seaside pool, south of Saltmere. */
  | 'deepend' | 'cookoff'
  /** Red rock country in the far west, where the tug of war is held. */
  | 'canyon'
  /** The long bridge to Arena Island, and the square in front of the Colosseum. */
  | 'gladiator' | 'colosseum'
  /** The shrines of the three faiths, see faiths.ts. */
  | 'helixshrine' | 'duckshrine' | 'cheeseshrine';

export const PLACE_NAMES: Record<PlaceId, string> = {
  village: 'Out in the country', pier: 'The pier', beach: 'The beach', dojo: 'The dojo', market: 'The market',
  station: 'The station', square: 'Town square', tavern: 'Outside the tavern', bank: 'The bank',
  forest: 'The forest', mine: 'The mountain mine', kitchen: 'The kitchen', scrapyard: 'The scrapyard',
  harbour: 'The harbour', shipyard: 'The shipyard',
  depot: 'The trade post', saltmere: 'Saltmere', barleywick: 'Barleywick',
  track: 'The town stadium', clinic: 'The clinic',
  forge: 'The forge', crowfield: 'The Harvest Cathedral', splatter: 'The Paint Works', pit: 'The Titans\u2019 Pit',
  guesthouse: 'The guest house', bridge: 'The footbridge', island: 'Gull Island', watchtower: 'The watchtower', library: 'The library', skytower: 'The sky tower',
  park: 'Whirligig Pier',
  busstation: 'The express station', green: 'Gramophone Green',
  cablecar: 'The cable car', crown: 'The Frozen Crown',
  cheeselift: 'The cable car to Cheese Mountain', cheese: 'Cheese Mountain',
  gauntlet: 'Wallop Bay', bullring: 'The Bullring', whalebay: 'Whale Bay', bikeyard: 'The bike yard', deepend: 'The Deep End', cookoff: 'The Gorgon\u2019s Kitchen', canyon: 'So Long Canyon',
  gladiator: 'The Gladiator Bridge', colosseum: 'The Colosseum',
  roost: 'The ray roost',
  helixshrine: 'The shrine of the Helix Fossil', duckshrine: 'The shrine of the Rubber Duck', cheeseshrine: 'The shrine of the Stinky Cheese',
  mumblewood: 'Mobs in the forests', brrrlands: 'Mobs in the snow', grumble: 'Mobs in the red rocks', gloop: 'Mobs in the marshes', sizzle: 'Mobs in the dunes', hollow: 'Mobs in the mountains',
};
