import './sheet.css';
import { arrange, arrangeStinger, type Performance } from '../band/arrange';
import { Orchestra, Playing } from '../band/player';
import { TUNES, type StingerId, type Tune } from '../band/tunes';
import { Desk, toBuffer } from '../desk';
import { makeLoop, makeOneShot, ONE_SHOTS, type LoopName, type OneShot } from '../effects/library';
import { babble, grunt, number, shout, sneeze, sob, timber, voiceOf } from '../effects/voices';
import { DEFAULT_MIX } from '../mix';

/** Everything there is to hear, with a button each. Run `npm run dev` and open sounds.html. */

const ctx = new AudioContext();
const desk = new Desk(ctx, DEFAULT_MIX);
const band = new Orchestra({ ctx, out: desk.into('music'), echo: desk.echo });
const { random } = Math;

const FANFARES: Record<StingerId, string> = {
  eventStart: 'An event begins', winner: 'Somebody won', arenaCall: 'The arena opens', lastTwo: 'The last two in the arena', brawlWon: 'Somebody won a street fight', born: 'Somebody is born', strike: 'A gem or a rich vein', dish: 'A perfect dish', forge: 'Something special from the forge', spotted: 'Spotted by the guard dog', found: 'Found in hide and seek', level: 'A skill goes up',
  Common: 'Common find', Uncommon: 'Uncommon find', Rare: 'Rare find', Epic: 'Epic find', Legendary: 'Legendary find',
};
const SOUNDS: Record<OneShot, string> = {
  grass: 'Step on grass', sand: 'Step on sand', wood: 'Step on wood', stone: 'Step on paving', snow: 'Step in snow', dirt: 'Step on dirt', puddle: 'Step in a puddle', cast: 'Casting a line', nibble: 'A nibble', splash: 'A catch', reel: 'Reeling in',
  punch: 'Punch', kick: 'Kick', haymaker: 'Knockout blow', ringBell: 'Ringside bell', gasp: 'Onlookers gasp', snore: 'Out cold', phone: 'Somebody starts filming', post: 'Practice post', clang: 'Metal weapon', bonk: 'Wooden weapon', slap: 'Swordfish, as a weapon', bowstring: 'Bow', sling: 'Slingshot', spell: 'Staff', orb: 'A mob comes out of its orb', arrowHit: 'Hit from afar', squeak: 'Rubber chicken, as a weapon', swish: 'Missing somebody',
  land: 'Landing on the ground', crate: 'Weapon crate lands', flutter: 'Parachute', coins: 'Coins', hammer: 'Hammer', anvil: 'Hammer on an anvil', quench: 'Glowing iron in water', pick: 'Pickaxe on rock', drip: 'Drip in the mine', cart: 'Mine cart', axe: 'Axe in a tree', creak: 'Tree about to fall', treeFall: 'Tree falls', giantFall: 'Giant tree falls', ladle: 'Stirring a pot', knife: 'Chopping vegetables', cutlery: 'Knife and fork', slurp: 'Eating soup', dive: 'Camera dives to an event', rush: 'Camera crosses the sea',
  beamUp: 'Taken by a beam', arrive: 'Falling from the sky', rocket: 'Firework goes up', burst: 'Firework bursts', cheer: 'Crowd cheers', smallCheer: 'A few people cheer',
  wallop: 'A giant mallet hits somebody', boing: 'A giant bouncer', machines: 'The gauntlet wakes up', summitBell: 'The bell at the top of the gauntlet',
  iceStep: 'Step on ice', iceCreak: 'Ice about to give way', iceBreak: 'A floe breaks', iceShelf: 'The shelf breaks up', bolt: 'A crack across the lake', frost: 'The lake freezes', plunge: 'Falling in', dip: 'Catching the edge', chatter: 'Teeth',
  beastStep: 'The beast takes a step', beastStomp: 'It stomps', beastSwipe: 'It swipes', beastRoar: 'It roars', beastHurt: 'It is hurt', beastFalls: 'It falls', beastRises: 'It comes out of the sea',
  wheelThud: 'The cheese lands', wheelHit: 'The cheese meets somebody', wheelTopples: 'The cheese falls over', trapSnap: 'The giant mousetrap goes off',
  splat: 'A tomato lands', pour: 'A load of tomatoes', giantSplat: 'The giant tomato bursts', balloonPop: 'A water balloon bursts', balloonPour: 'A load of water balloons', giantPop: 'The giant water balloon bursts', snowHit: 'A snowball lands', snowPour: 'A load of snowballs', giantSnow: 'The giant snowball bursts', skid: 'A lorry skids', backsUp: 'A lorry reverses', geyser: 'The fountain washes the square',
  paintGun: 'A paint gun', paintHit: 'Paint on somebody', paintMiss: 'Paint on a wall', paintPop: 'A team gets its color', airHorn: 'The horn at the start of paintball', heave: 'One end of the rope pulls', squelch: 'Somebody lands at the bottom of the canyon', mudSplash: 'The first of a round lands down there',
  snakes: 'The chef’s snakes hiss', glare: 'The chef glares', petrified: 'Somebody turns to stone', crumbles: 'Stone falls off the chef', lid: 'The giant lid opens', shouts: 'The chef has a word with everybody', serviceBell: 'A dish is ready',
  boardLands: 'A skateboard lands', boardClatter: 'A skateboard on its own', tapCreak: 'Somebody turns the giant tap', gurgle: 'The pool runs out', pipePop: 'Out of the overflow', foamPlop: 'Into the foam', verdict: 'A duck gives its mark',
  cannon: 'Cannon', smash: 'A cannonball hits', shipBell: 'Ship’s bell', timbers: 'A ship creaks', sail: 'A sail fills', slipway: 'A new ship slides into the water', armSlam: 'The kraken slams the deck', krakenCall: 'The kraken calls', krakenHurt: 'The kraken loses an arm', krakenSinks: 'The kraken gives up',
  comeApart: 'Whoever died in an event comes apart', comeTogether: 'And is put together again at the clinic',
  neck: 'The scarecrow turns its head', caw: 'Crow',
  tailSlap: 'The whale’s tail comes down', bikeBell: 'Bicycle bell', clatter: 'A bike lands on the heap',
  screams: 'A whole train screams', scream: 'One or two scream', bars: 'Safety bars', airBrakes: 'Rollercoaster brakes',
  scratch: 'Record scratch', skip: 'The record sticks', needle: 'Needle down', chair: 'A chair pops up', sit: 'Sitting down', trapdoor: 'Trapdoor', umbrella: 'Umbrella opens',
  dogSnore: 'Guard dog snores', dogGrunt: 'Guard dog stirs', dogBark: 'Guard dog barks', chain: 'Its chain', tin: 'Treading on a tin', scrap: 'Going through scrap', box: 'Moving in a cardboard box',
  bark: 'Dog', meow: 'Cat', cluck: 'Chicken', quack: 'Duck', peep: 'Chicks and ducklings', coo: 'Pigeon', oink: 'Smeltusk', cub: 'Grizzicle', whinny: 'Auroryx', rabbit: 'Flurrit', sprout: 'Sproutle', pop: 'Capling', bellow: 'Thornbuck', lowing: 'Shiveryak', cinder: 'Cinderpug', dragon: 'Toastwyrm', croak: 'Croakle', grumble: 'Mudgeon', snap: 'Murkmaw', giggle: 'Pricklet', honk: 'Scootrich', riddle: 'Sphinxlet', hum: 'Shardle', zap: 'Boltbeard', hoot: 'Prismowl', moo: 'Bull', baa: 'Sheep', snort: 'An angry bull',
  bird: 'Bird', gull: 'Seagull', owl: 'Owl', frog: 'Frog', trainWhistle: 'Train whistle', shipHorn: 'Ferry horn', hiss: 'Train brakes', thunder: 'Thunder',
};
const ALWAYS: Record<LoopName, string> = { sea: 'Sea, far away', shore: 'Waves on the beach', breeze: 'Breeze', highWind: 'High above the town', crickets: 'Crickets', murmur: 'Busy market', rain: 'Light rain', downpour: 'Pouring rain', howl: 'Strong wind', campfire: 'Campfire', hearth: 'The forge', stove: 'Stove', growl: 'Guard dog growls', vinyl: 'Dust on a record', wheel: 'The rolling cheese', beastBreath: 'The beast breathes', leaves: 'Wind in the leaves', underWay: 'On board a ship', liftChain: 'Rollercoaster going up', coasterRush: 'Rollercoaster going down', carouselOrgan: 'Carousel organ', freewheel: 'Riding a bike', ringside: 'Ring round a street fight', storm: 'Arena storm', train: 'Train', airship: 'Airship', bus: 'Bus', car: 'Car', beam: 'Beams of light', wheels: 'Skateboards on tiles', torrent: 'The giant tap is on' };
const PEOPLE: Record<string, () => Float32Array<ArrayBuffer>> = {
  'Chatting': () => babble(voiceOf(Math.floor(random() * 200)), 'calm', random, 9),
  'Selling something': () => babble(voiceOf(Math.floor(random() * 200)), 'happy', random),
  'Arguing': () => babble(voiceOf(Math.floor(random() * 200)), 'cross', random),
  'Hey': () => grunt(voiceOf(Math.floor(random() * 200)), 'hey', random),
  'Training': () => grunt(voiceOf(Math.floor(random() * 200)), 'effort', random),
  'Being hit': () => grunt(voiceOf(Math.floor(random() * 200)), 'ouch', random),
  'Knocked out': () => grunt(voiceOf(Math.floor(random() * 200)), 'down', random),
  'Egging on a fight': () => shout(voiceOf(Math.floor(random() * 200)), random),
  Counting: () => number(voiceOf(Math.floor(random() * 200)), random),
  'A sneeze': () => sneeze(voiceOf(Math.floor(random() * 200)), random),
  'Timber!': () => timber(voiceOf(Math.floor(random() * 200)), random),
  'Crying about a fight': () => sob(voiceOf(Math.floor(random() * 200)), random),
};

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  Object.assign<object, object>(element, props);
  element.append(...children);
  return element;
}

// --- The band ---------------------------------------------------------------

let now: { playing: Playing; button: HTMLButtonElement } | null = null;
let asked = 0;
const title = make('strong', {}, 'Pick something to hear');
const stop = make('button', { type: 'button', onclick: () => silence() }, 'Stop');

function silence() {
  asked++;
  now?.playing.fadeOut(0.3);
  now?.button.setAttribute('aria-pressed', 'false');
  now = null;
  title.textContent = 'Pick something to hear';
}

async function perform(name: string, button: HTMLButtonElement, write: () => Performance) {
  await ctx.resume();
  const again = now?.button === button;
  silence();
  if (again) return;
  const turn = asked;
  title.textContent = `Getting ready: ${name}`;
  const p = write();
  try {
    await band.prepare(p);
  } catch {
    title.textContent = 'The instruments could not be loaded. Check the connection and try again.';
    return;
  }
  if (turn !== asked) return;
  now = { playing: new Playing(band, p, ctx.currentTime + 0.1), button };
  button.setAttribute('aria-pressed', 'true');
  title.textContent = name;
}
const old: Playing[] = [];
setInterval(() => {
  if (now && !old.includes(now.playing)) old.push(now.playing);
  for (const p of [...old]) if (!p.update()) old.splice(old.indexOf(p), 1);
  if (now && ctx.currentTime > now.playing.endsAt + 1) silence();
}, 100);

const tuneButton = (tune: Tune) => {
  const event = tune.when !== 'day' && tune.when !== 'night';
  const button = make('button', { type: 'button', ariaPressed: 'false' }, tune.title);
  button.onclick = () => perform(tune.title, button, () => arrange(tune, { random, choruses: 2, shift: event ? 0 : Math.floor(random() * 5) - 2, ending: true, full: event }));
  return button;
};

// --- Single sounds ----------------------------------------------------------

function play(samples: Float32Array<ArrayBuffer>, level: number, loop = false) {
  void ctx.resume();
  const source = new AudioBufferSourceNode(ctx, { buffer: toBuffer(samples), loop });
  const gain = new GainNode(ctx, { gain: level });
  source.connect(gain).connect(desk.into('town'));
  gain.connect(new GainNode(ctx, { gain: 0.15 })).connect(desk.townEcho);
  source.start();
  return source;
}
const soundButton = (name: string, samples: () => Float32Array<ArrayBuffer>) => make('button', { type: 'button', onclick: () => play(samples(), 0.6) }, name);
const loopButton = (id: LoopName) => {
  let source: AudioBufferSourceNode | null = null;
  const button = make('button', { type: 'button', ariaPressed: 'false' }, ALWAYS[id]);
  button.onclick = () => {
    if (source) source.stop();
    source = source ? null : play(makeLoop(id, random), 0.5, true);
    button.ariaPressed = String(source !== null);
  };
  return button;
};

// --- The score going by -----------------------------------------------------

const canvas = make('canvas');
const COLORS = { tune: '#ffc23d', colour: '#4fd0a0', backing: '#4aa8ff', bass: '#ff7a59', beat: '#aec2b7' } as const;
const AHEAD = 6, BEHIND = 2;
function draw() {
  requestAnimationFrame(draw);
  const ratio = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) [canvas.width, canvas.height] = [Math.round(w * ratio), Math.round(h * ratio)];
  const g = canvas.getContext('2d')!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  const line = (w * BEHIND) / (AHEAD + BEHIND);
  g.fillStyle = '#f5efdf44';
  g.fillRect(line, 0, 1, h);
  if (!now) return;
  const { performance: p, startsAt } = now.playing;
  const t = ctx.currentTime - startsAt, scale = w / (AHEAD + BEHIND);
  for (const n of p.notes) {
    const x = line + (n.at - t) * scale;
    if (x > w) break;
    const wide = Math.max(4, (n.by === 'drums' ? 0.06 : n.length) * scale - 2);
    if (x + wide < 0) continue;
    const sounding = t >= n.at && t < n.at + Math.max(0.12, n.length);
    g.globalAlpha = sounding ? 1 : 0.55;
    g.fillStyle = COLORS[n.layer];
    const y = n.by === 'drums' ? h - 10 - (n.pitch % 4) * 4 : h - 30 - ((n.pitch - 26) / 76) * (h - 44);
    g.beginPath();
    g.roundRect(x, y - 3, wide, sounding ? 8 : 6, 3);
    g.fill();
  }
  g.globalAlpha = 1;
}
requestAnimationFrame(draw);

// --- The page ---------------------------------------------------------------

const section = (name: string, about: string, small: boolean, buttons: HTMLElement[]) => make('section', {}, make('h2', {}, name), make('p', {}, about), make('div', { className: `list${small ? ' small' : ''}` }, ...buttons));
const tunes = (...when: Tune['when'][]) => TUNES.filter((t) => when.includes(t.when)).map(tuneButton);
const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as T[];

document.querySelector('#sounds')!.append(
  make('header', {}, make('h1', {}, 'Chatlings sounds'), make('p', {}, 'Everything the stream can play. Press a tune again to stop it. The band arranges a tune afresh every time it plays, so it never comes out quite the same.')),
  make('div', { className: 'score' }, canvas, make('div', {}, title, stop)),
  section('Town by day', 'Picked at random, with a short rest between two tunes.', false, tunes('day')),
  section('Town by night', 'Slower and softer, from dusk until dawn.', false, tunes('night')),
  section('Events', 'These go round for as long as the event lasts: the fishing derby, the dojo contest, the market rush, the gold rush, the timber contest, hide and seek, the beast, the cheese roll, thin ice, musical chairs, statues, the tug of war, the big shred, the cook-off, the arena and street fights.', false, tunes('derby', 'dojo', 'market', 'gold-rush', 'timber', 'hide', 'beast', 'cheese', 'ice', 'chairs', 'statues', 'pull', 'skate', 'cookoff', 'arena', 'brawl')),
  section('Fanfares', 'A few notes for one moment.', false, keys(FANFARES).map((id) => {
    const button = make('button', { type: 'button', ariaPressed: 'false' }, FANFARES[id]);
    button.onclick = () => perform(FANFARES[id], button, () => arrangeStinger(id));
    return button;
  })),
  section('People', 'Everybody mumbles in a voice of their own. Each press is somebody else.', true, keys(PEOPLE).map((name) => soundButton(name, PEOPLE[name]))),
  section('Sounds', 'On stream these get quieter with distance from the camera.', true, keys(SOUNDS).map((id) => soundButton(SOUNDS[id], () => makeOneShot(id, random, Math.floor(random() * ONE_SHOTS[id].versions))))),
  section('All around', 'These play for as long as the camera is near. Press again to stop.', true, keys(ALWAYS).map(loopButton)),
);
