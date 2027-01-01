import type { ModelInfo } from '../shared';
import type { ModelId } from './catalogue';

/**
 * Which models need no entry in solids.ts, because the cameras know them already or can look past them. Every other large model is measured
 * by scripts/solids.ts, and a test makes sure that none is forgotten.
 */

/** Made of ropes, lamps and posts, or cloth that one can see past. */
const THIN = new Set<string>(['string_lights', 'bunting', 'sign', 'street_lamp', 'square_lights', 'candelabra', 'note_lamp', 'cheese_lamp', 'orb_lamp', 'ice_lamp', 'splat_net', 'titan_rope', 'scaffold', 'bike_sign', 'news_board', 'stretcher', 'parachute', 'balloons', 'mooring_mast', 'scarecrow']);
/** They come and go, or are always on the move. Trains and everything else that drives is in engine/camera/passing.ts. */
const MOVES = /^(train_|bus$|car$|express_car|sky_ray|airship|cable_cabin|cheese_cabin|ferris_(wheel|cabin)|carousel_|mousetrap_bar|whale_tail|bicycle|coaster_car|rowboat|fishing_boat|ferry|ship_|pirate|supply_|armoury|weapon_)/;
/** engine/sim/world.ts, run/stadium.ts, games/bulls/ring.ts, skate/pieces.ts and sim/titansPit.ts say what is solid of these. */
const KNOWN = /^(deep_end_(stairs|yard)$|stadium_|finish_arch|flame_tower|ring_bay|bull_gate|titan_|pit_stand|gramophone_|works_|cheese_(gate|span|stand|benches)$|mousetrap$|kitchen$|clinic$|forge$|monument$|fountain$|banner$|fort$|market_stall$|platform$|ore_rock$|tree_palm$)/;

export const isSeeThrough = (id: ModelId, m: ModelInfo) => (m.solid && !id.startsWith('deep_end_')) || !!m.boxes || m.h < 1.9 || Math.max(m.w, m.d) < 1.6 || THIN.has(id) || MOVES.test(id) || KNOWN.test(id);
