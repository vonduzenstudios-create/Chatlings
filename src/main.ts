import { createSound } from './audio';
import { chatForPage } from './chat/page';
import { LocalTown, RemoteFeed, SEASONS, Show, WEATHER_KINDS } from './engine';
import { createModels } from './models';
import { ITEMS, SLOTS, type ItemId } from './shared';
import { createStreamUi } from './ui';

/**
 * The stream page. With ?live it shows the town program that served it.
 * Without, a small town lives inside the page, for trying things out; ?speed=4 makes that one live faster.
 */

const LONGEST_FRAME = 0.1;
/** Milliseconds of every frame for getting things ready, in the first seconds after the page has opened. */
const REHEARSAL = 6;
/**
 * The picture runs so many seconds behind the town, so that the cameras know what is about to happen and are there in time.
 * &delay=5 makes it more, and &delay=0 switches it off. A town inside the page answers at once, unless it is asked for a delay.
 */
const DELAY = 3, LONGEST_DELAY = 20;
const query = new URLSearchParams(location.search);
const delayOr = (usual: number) => {
  const asked = query.get('delay'), seconds = asked === null || asked === '' ? NaN : Number(asked);
  return Number.isFinite(seconds) ? Math.min(LONGEST_DELAY, Math.max(0, seconds)) : usual;
};

/** Something to film. `tick` takes real seconds and gives back how many passed in the game. */
interface Source { feed: LocalTown['feed'] | RemoteFeed; tick(dt: number): number; after?(show: Show): void }

function localTown(): Source {
  const { chat, say, panel } = chatForPage(query);
  // &residents=0 leaves out the people who live in the town, to see an event with only a few.
  const residents = query.get('residents');
  const town = new LocalTown(chat, residents === null ? undefined : Number(residents), delayOr(0));
  const speed = Number(query.get('speed')) || 1;
  // ?season=winter&weather=snow&hour=20, or any of them.
  const oneOf = <T extends string>(list: readonly T[], word: string | null) => list.find((x) => x === word);
  const season = oneOf(SEASONS, query.get('season')), weather = oneOf(WEATHER_KINDS, query.get('weather')), hour = query.get('hour');
  if (season || weather || hour) town.visit({ season, weather, hour: hour ? Number(hour) : undefined });
  // ?event=derby, or the id of any other event: people start to gather for it right away.
  const event = query.get('event');
  if (event) town.sim.schedule.bringForward(event, town.sim.time + 1);
  // &away=40 adds players who haven't been in chat for a while, to fill the stands of an event.
  for (let i = 0; i < (Number(query.get('away')) || 0); i++) {
    const c = town.sim.hear({ userId: `away:${i}`, name: `AwayViewer${i + 1}`, color: null, command: 'birth' });
    if (c) town.sim.sendAway(c);
  }
  void chat.start();
  // For trying things from the browser console: town.say('Dan', '!birth')
  Object.assign(testing, { sim: town.sim, say, visit: (want: Parameters<LocalTown['visit']>[0]) => town.visit(want) });
  panel?.addButton('My character', 'Opens the character page of whoever you are typing as', async () => {
    const { toggleCharacterPage } = await import('../website/page/beside');
    toggleCharacterPage({
      profile: (id) => town.sim.profile(id),
      profileOfUser: (userId) => town.sim.profileOfUser(userId),
      equip: (id, slot, item) => town.sim.equip(id, slot, item),
      restyle: (id, part, value) => town.sim.restyle(id, part, value),
      onScreen: () => show.onScreen(),
    }, panel.viewer);
  });
  panel?.addButton('Admin', 'For testing: start events, add test players, and much more', async () => {
    const { toggleAdmin } = await import('../website/page/admin/beside');
    toggleAdmin(town.admin);
  });
  panel?.addButton('Season', 'For testing: goes to a bright day in the next season', () => {
    const next = SEASONS[(SEASONS.indexOf(town.sim.season) + 1) % SEASONS.length];
    town.visit({ season: next, weather: 'clear', hour: 11 });
  });
  panel?.addButton('Weather', 'For testing: goes to the next kind of weather this season can have', () => {
    const { season } = town.sim, before = town.sim.weather;
    for (let i = 1; i < WEATHER_KINDS.length && town.sim.weather === before; i++) {
      const weather = WEATHER_KINDS[(WEATHER_KINDS.indexOf(before) + i) % WEATHER_KINDS.length];
      town.visit({ season, weather });
    }
  });
  panel?.addButton('Volume', 'The same as pressing V', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v' })));
  panel?.addButton('Free clothes', 'For testing: hands whoever you are typing as something for every slot', () => {
    const profile = town.sim.profileOfUser(panel.viewer().userId);
    if (!profile) return;
    for (const slot of SLOTS) {
      const choice = (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].slot === slot && ITEMS[id].grade !== 'Legendary');
      town.sim.characters[profile.id].owned.add(choice[Math.floor(Math.random() * choice.length)]);
    }
  });
  panel?.addButton('Mob battle', 'For testing: whoever you are typing as has one with whoever is nearest', () => {
    const profile = town.sim.profileOfUser(panel.viewer().userId);
    if (profile) town.sim.stageMobBattle(town.sim.characters[profile.id]);
  });
  return {
    feed: town.feed,
    tick(dt) {
      return town.tick(town.admin.passes(dt * speed), dt);
    },
  };
}

async function liveTown(): Promise<Source> {
  const feed = new RemoteFeed(`${location.origin.replace(/^http/, 'ws')}/live`, () => location.reload(), delayOr(DELAY));
  await feed.arrived;
  let told = 0;
  return {
    feed,
    tick: (dt) => feed.update(dt),
    after(show) {
      const now = performance.now();
      if (now - told < 500) return;
      told = now;
      feed.tellOnScreen(show.onScreen());
    },
  };
}

const testing: Record<string, unknown> = {};
const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
document.body.style.background = '#15241f';
document.body.prepend(canvas);

const source = query.has('live') ? await liveTown() : localTown();
const show = new Show(source.feed, canvas, await createModels());
await show.ready();
const ui = createStreamUi(document.querySelector<HTMLElement>('#app')!, show);
const sound = createSound();

function step(dt: number) {
  const passed = source.tick(dt);
  show.update(dt, passed);
  source.after?.(show);
  sound.update(show.scene(), dt);
  ui.update(show.state());
}

let running = true;
let last = performance.now();
function frame(now: number) {
  // The first frame can be stamped slightly before `last`.
  const dt = Math.min(LONGEST_FRAME, Math.max(0, now - last) / 1000);
  last = now;
  if (running) {
    step(dt);
    show.draw(ui);
    show.rehearse(REHEARSAL);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

Object.assign(testing, { show, ui, sound, feed: source.feed, step, draw: () => show.draw(ui), pause: () => (running = false), play: () => (running = true) });
Object.assign(window, { town: testing });
