# Chatlings

An idle life sim that a whole Twitch chat plays together. Viewers type `!birth`, then give their character things to do (`!fish`, `!train`, `!work`…). Nobody steers a character directly. A directed camera tells the town's story on stream.

```
npm install
npm run dev        # the stream screen with a small town living in the page, for trying things
npm test
npm run typecheck
npm start          # the whole thing: asks for a Twitch channel, starts the town, and opens its pages if there is no channel
```

On Windows, double-click `Start the town.cmd` instead of typing `npm start`. It needs [Node.js](https://nodejs.org/en/download).

With `npm run dev`, the chat box has a "My character" button. It opens the player's page beside the game, for whoever the box is typing as. "Admin" opens the admin page there, for this small town.

On the stream page, press **V** for the volumes. "Copy volumes" gives the text to paste into `src/audio/mix.ts`, which sets them for everyone.

Press **L** to move and resize the panels by dragging. "Copy layout" gives the text to paste into `src/ui/layout.ts`, which sets the positions for everyone.

## Who works where

Each job stays in its own folder, so work can go on side by side.

| Folder | Job | Hands over |
| --- | --- | --- |
| `src/shared/` | The definitions everybody uses. Small and stable: ask the engine work before changing one. | types, item list, command list |
| `src/engine/` | The town simulation, its schedule, the world view and the camera director | `StreamSource`, `TownApi` |
| `src/engine/arena/` | The arena battle: Arena Island (`island.ts`), the colosseum on it (`colosseum.ts`), where battles are fought and how they go there (`venues.ts`), Last Laugh Island for the battle royale (`royale/`), the airship that takes people there (`airship.ts`), the fighting (`battle.ts`), weapons, the storm, and what the cameras are told (`report.ts`). No three.js. Its pictures are in `view/arena.ts` and its shots in `camera/arenaShots.ts` | `Arena` |
| `src/engine/brawl/` | Street fights and mob battles: finding room for one, the blows, the ring of bystanders and what each of them does. No three.js. Its shots are in `camera/brawlShots.ts` and its screen in `src/ui/panels/brawl.ts` | `Brawls` |
| `src/engine/fight/` | How people fight with their bare hands: every blow, and which ones belong to which style (`moves.ts`). No three.js. The style itself is in `src/shared/fighting.ts` and the animations are in `src/models/people/fighting.ts` | `MOVES`, `fistsOf`, `nextMove` |
| `src/engine/games/` | Events with rules of their own, such as hide and seek: a folder for each, and the runner they share. No three.js. Their shots are in `camera/games/` and their scenery in `view/games/` | `Games` |
| `src/engine/coach/` | The express, the fast trains to events out of town: their tracks on posts, their timetable, and the people on them. In the code they are still called buses. No three.js. The trains are drawn by `view/traffic.ts`, the tracks by `view/viaducts.ts`, and the shots are in `camera/busShots.ts` | `Buses`, `BUS_STOPS`, `LINES_TO` |
| `src/engine/canyon/` | So Long Canyon in the far west: its shape, the ways to walk there, and its road. No three.js | `CANYON`, `route` |
| `src/engine/lift/` | The cable cars to the Frozen Crown and to Cheese Mountain: their lines, their cabins, and the people on them. No three.js. The cabins are drawn by `view/lift.ts` and the shots are in `camera/liftShots.ts` | `Lift`, `LINES` |
| `src/engine/sneak/` | The scrapyard: its plan, the dog's moods, and everybody who tiptoes past it. No three.js. The dog is drawn by `view/guardDog.ts` and the shots are in `camera/sneakShots.ts` | `Scrapyard`, `YARD` |
| `src/engine/wilds/` | Wild country: what a glade is, those that were chosen by hand, the open places on Last Laugh Island, and the sky rays. No three.js. The rays are drawn by `view/traffic.ts` | `WILD_CORNERS`, `ISLE_GLADES`, `rayAt` |
| `src/engine/bridges/` | The bridge to Arena Island: where it begins and ends, the height of its deck, and the pieces it is drawn in. No three.js | `ENDS`, `BRIDGES`, `onBridge`, `banked` |
| `src/engine/taming/` | The creatures in the glades, everybody who creeps up on them, and the orbs that mobs come out of. No three.js. The animals, mobs and orbs on the page are drawn by `view/mobs.ts` and the shots are in `camera/tameShots.ts` | `Wilds`, `summons.ts` |
| `src/engine/run/` | The running track (`track.ts`), how people get round it together (`pack.ts`), training on it (`running.ts`), and the plan of the stadium that it starts in (`stadium.ts`). No three.js. The town race uses all but the training | `RunningTrack`, `Pack` |
| `src/engine/sea/` | The sea: the chart and the ships' courses (`charts.ts`, `ships.ts`), voyages and their crews (`sea.ts`), fights with pirates and the kraken, and the shipyard (`yard.ts`). No three.js. The ships are in `src/models/ships/`, their picture in `view/sea.ts` and the shots in `camera/seaShots.ts` | `Sea`, `SeaStatus` |
| `src/engine/fair/` | The amusement park, Whirligig Pier: the rollercoaster's track (`coaster.ts`), all rides, seats and timetables (`rides.ts`), and the people in line and on board (`fair.ts`). No three.js. The rides are drawn in `src/models/world/fair.ts` and `view/fair.ts`, and filmed in `camera/rideShots.ts` | `Fair`, `RIDES`, `seatAt` |
| `src/engine/admin/` | What the admin page can do to a town: start and end events, test players, gifts, fights, the calendar, the speed. The page is in `website/page/admin/` | `Admin` |
| `src/chat/` | Twitch and pretend chat, spellings, cooldowns, flood control | `ChatSource` |
| `src/ui/` | The stream screen: camera frames, events list, name tags, ticker | `createStreamUi(root, source): StreamUi` |
| `src/audio/` | Music, fanfares, voices and town sounds, all played by the stream page | `createSound(): Sound`, fed with `Show.scene()` |
| `src/models/` | Buildings, props, vehicles, people, animation, and the size list in `catalogue.ts` | `createModels(): Promise<Models>` |
| `website/` | The player's character page and its small server | |
| `server/` | The town program: keeps the simulation running, feeds the stream page, starts the website | `Town` |
| `docs/reference/` | Code behind the approved mockups, to borrow looks and colours from | |

Two files are shared but belong to one job: the models work owns `src/shared/items.ts` (an item is added together with its model) and `src/models/catalogue.ts`.

## Sound

`npm run dev` and `sounds.html` give a page with a button for every tune and sound. `npx vite build --mode sounds` builds that page alone.

- **Music** (`src/audio/band/`): the tunes are written out in `tunes.ts` as chords and a melody, for this game, so nobody else can claim them. `arrange.ts` decides who plays what, afresh each time. `make_samples.py` recorded the instruments, from a soundfont with an MIT licence.
- **Sounds and voices** (`src/audio/effects/`): calculated when the page opens. There are no recordings.
- **What is heard when**: `town.ts` listens from where the main camera is, and takes its timing from the animations. If a clip in `src/models/people/clips.ts` changes length, `audio.test.ts` says so. `jukebox.ts` picks the music. `index.ts` does countdowns and fanfares.
- OBS plays the sound at once: tick "Control audio via OBS" in the browser source. Other browsers wait for a click on the page, so a second copy that is only being looked at stays quiet.

## Large titles

The coral band over the main camera. Every title goes through `Banner` in `src/engine/camera/banner.ts`, which leaves each one up until it can have been read (`readingTime`) and makes the next wait for that, but never longer than 1.5 seconds. Only countdowns change at once. A game's small stories, such as who slipped, are dropped when they would come right after another title or more than 3 seconds late (`CLIMAX`, `STILL_NEWS` in `director.ts`), and medals get none once the results have left the screen. The caption box still tells of them. `src/ui/panels/title.ts` picks the size of the letters so that all of the words fit. Keep titles short all the same: about four words, and a note of up to eight.

## The stream screen

Matthew wants it tidy, with little text that reads at a glance. Say each thing in one place only: what a graph or a bar shows already doesn't belong in the caption or the heading as well.

- **Top line** (`src/ui/panels/status.ts`): season, weather, a sun or a moon, how many players are awake, and what the town is building. The building goes while an event is on, and the whole line makes way for health bars.
- **Right column** (`events.ts`): between events the next one, three more, and what players are doing (`doing.ts`, from `doingOf` in `src/engine/feed.ts`). Each of those is named by its command, so the graph also shows newcomers what they can type. While people gather: how many are in and what there is to win. During an event: its graph, and one line for the next event.
- **The strip for newcomers** (`join.ts`) is 34 pixels tall, a quarter of what it was. Matthew asked for that.
- Whatever lies on a camera has the color `--card`. Nothing has letters smaller than 26 pixels.

## Games

A game is an event that people join with one command and that then plays by its own rules until somebody has won. `src/engine/games/runner.ts` does what they all have in common: entries, volunteers, getting people to the start, five more seconds for latecomers, the winner's moment, prizes and the way home. To add one:

1. The rules in `src/engine/games/<id>/`, as `GameRules` with a `Game` (both explained in `game.ts`), and a line in `games.ts`.
2. How it is filmed in `src/engine/camera/games/<id>.ts`, as a `GameCamera`, and a line in the `index.ts` there. The director cuts between the `spots` that the game reports. A spot with a `title` gets the main camera at once, but below a score of 90 only if there has been no other title for 10 seconds. Let the game say when it is about to be decided, with `climax`: see "How an event ends on camera".
3. Its scenery and effects, if it has any, in `src/engine/view/games/<id>.ts`, as a `GameView`, and a line in the `index.ts` there. Every view is made in the first seconds after the page opens, and `Stage.rehearse` then compiles the shaders of whatever is in the scene. A material that your view only makes later, or throws away in between, needs a mesh with it that is always there and never `visible`, or the picture stutters when it first shows.
4. A line in `EVENTS` in `src/engine/sim/events.ts`, and `ready: true` for its command in `src/shared/chat.ts`.
5. A place. Matthew decided that every event happens at a real place in the world that people have to go to, one that is there all the time. It can be anywhere in town, or on its own land out of town: see "Buses to events out of town".

The events panel shows whatever `board()` returns. That is one graph, a name and a few words, because Matthew wants the whole event to be readable at a glance: no lists of names and numbers. The graphs are in `EventChart` in `src/shared/stream.ts`, and they all work for 5 people and for 1,000: a `ring` that runs out with the people who are left (`ringOf` in `game.ts`), `columns` for teams, a `race` with everybody on the track (`raceOf`), and `bars` for scores. `src/ui/panels/chart.ts` draws them. End the page address in `?event=<id>` to have people gather for an event right away; `&crowd=200` adds players and `&speed=4` saves time.

`result` ranks everyone, best first (or names the `team` that won, see "Prizes"), and `Sim.payOut` does the rest: coins, medals, items and the winner's moment. People who share a place are told so, but the brackets still go by the order in the list, with players before residents. Files in `games/<id>/` may import from `game.ts` but not from `runner.ts`, because the runner imports them.

Hide and seek (`games/hide/`) finds its hiding places from whatever stands in town (`places.ts`), so nothing needs doing when the map changes. With more than 100 people several of them count, one for every 50 and at most 16 (`SEEKER_FOR`, `MOST_SEEKERS`). How long a round takes is set at the top of `hide.ts`, and holds for any number of players.

**Three sizes.** Matthew wants every event to have a mode for 1 to 25 people, one for 25 to 100 and one for 100 to 1,000, "just for balance and camera purposes". `src/engine/sim/sizes.ts` picks it from how many take part, residents included, and the screen doesn't mention it. Most rules follow the number of people smoothly and need nothing of this. Where a small or a huge crowd needs something else, give a value for each size with `bySize`. What differs so far:

- Hide and seek has several seekers in a large crowd.
- The town race and the triathlon draw lots for the places at the start if a large crowd is likely (`lots` in `GameRules`). Otherwise only those who typed the command first could win.
- `src/engine/camera/crowdShot.ts` is a wide shot for small and large crowds, made for where the people are instead of for the place: closer to a handful, higher over a mass, and with whoever leads in the picture. `CROWDS` in it says which games use it and how often.

To try a small event, add `&residents=0` to the page address, because the residents join every event. `node --import tsx scripts/measure-cameras.ts race --residents=0` does the same for the camera numbers. `src/engine/games/sizes.test.ts` has the tests.

For everybody who takes part, a game has to work with 10 players and with 1,000, last two to four minutes, rank everyone from first to last, and reward its main skills as "What skills are worth" says.

No later event can start while a game is on. So whoever walks somewhere in a game needs a way out if they can't get there, and the runner stops any round after `LONGEST` (7 minutes): everybody gets the prize for taking part, nobody wins, and the town's log says which game it was.

**Thin ice** (`!ice`) is played on the lake of the Frozen Crown, see below. `src/engine/games/ice/field.ts` cuts the middle of the lake into floes, from a seed and the number of players, so the simulation, the camera and the drawing all get the same ones and only the state of each floe is sent. Round the floes a ring of ice breaks away early on, and the rest of the lake stays solid: whoever falls in swims there, gets a blanket and cheers for the others. After the winner the hole freezes over, and people walk home across it. `ice.ts` draws lots for the floes that break next, at a pace that depends on how many people should be left by then, so it takes two to three minutes with any crowd. The numbers are at the top.

A game that the whole town wins or loses together sets `together` in its result, or `lost` when nobody won. Then there is no winner on camera, and everybody gets the prize for taking part. `bar` in `board()` puts one long health bar across the top of the picture, and `shot` on a player lets something fly from their hands.

**The beast attack** (`!defend`) sends a giant beast from the sea to the monument in the square. If its health is gone in time, the town wins. How tough it is goes by how many joined: `expected` in `beast/beast.ts`, set so that the town wins about three in four. The beast plans its moves a little ahead (`acts` in `beast/moves.ts`), so the simulation, the camera and the drawing can all work out where it is. During the fight the main camera stays on the beast and on everybody around it (`holds` in its `GameCamera`), and only the second camera goes to single people. From the sea to the monument it is 88 m, past the arcades, and people who have to get round them go through the way between (`go` in `beast.ts`). The courses round the beast are in `COURSES` in `camera/games/beast.ts`.

## Dying in events

Matthew: "In any game where players die they should kind of fade away and digital particles rise from their corpse. After an event they all spawn at the hospital."

- There is one way to die, for every event. A game calls `host.die(player)` once the body lies still, and from then on leaves that player alone. The body lies there for a moment and comes apart, little square lights rise from it, and that player is gone until the end. They keep their place in the result, and it costs them nothing. The battles in `src/engine/arena` do the same in `knockOut`.
- When the event is over, everybody who died in it comes back in front of one of the four clinics, medals first and players before residents where they tied (`src/engine/heal/fallen.ts`). Each goes to the one nearest to their home, until that one has its share of the crowd, and then to the next nearest (`share` in `Afterlife`). They use the open ground in front, never the road, and nobody comes back where somebody stands. A thousand people take about half a minute. The main camera first goes to the clinic where most of them are (`reviveShot` in `director.ts`), and then to the medals.
- People die in the arena battles (`!arena`, `!melee`, `!duel`), in paintball, in the bull run when they are tossed or trip, in statues when they are caught for the second time, in the tug of war when they fall into the canyon, and in the cook-off when they turn to stone. In the kitchen they are wheeled out of sight first, and only whoever is still a statue at the end comes apart there. They don't in the other events: they swim out, sit in the pulp, fall down a trapdoor or wait for a medic. Street fights have nothing to do with this.
- What the page needs is in `Person.fade`: when it began, and whether they come or go. `DISSOLVE` in `src/models/kit/material.ts` takes the body apart. It reads how far it is from the number that also holds the white flash, which goes from 0 to 1 for a flash and from 2 to 3 for this. The lights are in `view/departed.ts`: one draw call for up to 1,024 people at a time, all worked out on the graphics card.

## The Frozen Crown and the cable car

A crater lake in the mountains, frozen all year, in a ring of ice spires up to 40 m tall, with an ice palace, a frozen waterfall and stands. At night the ice glows, and there are northern lights over the palace. It never rains up there, only snows.

- `src/engine/sim/crown.ts` has the shape of it: the lake, the rim, the way in, the stands, and the height of the ground (`crownAt`, which `land.ts` uses). `src/engine/sim/places/crown.ts` puts everything on it, from the models in `src/models/world/crown.ts`.
- The cable car runs all day. `src/engine/lift/line.ts` works out where every cabin is from the time alone, so the simulation, the drawing and the camera agree. To move a station, change its line in `LINES` there. The way on foot to the lower station is in `sim/world.ts`.
- There are two lines, `crown` and `cheese`. For another one, add it to `LINES`, say in `ROUTES` in `lift.ts` where people walk at the top, and in `WAYS` in `liftShots.ts` how it is filmed, and build it with `buildLine` in `places/cableCar.ts`.
- A game that people reach by cable car has `lift: '<line>'` in its rules and in its camera, and enough seconds of `gathers` in `events.ts`, as for the express. `lift.ts` then takes people up in time, and down again afterwards if the route has a way `down`. Eight stand where everybody can see them in a cabin, and the others are further inside, so any crowd fits. Whoever is too far away to catch the last cabin in time gets off at the top with the others all the same. Its shots are in `camera/liftShots.ts`.
- `Glow.ice` is a paint that lights up blue from the inside at night.
- `Dress.blanket` wraps anybody in a game in a blanket.

## The express to events out of town

An event that is too far away to walk to is reached by the express, a fast train on a track of its own. It runs on posts, over fields, rivers, roads and the railway, at up to 90 m/s, and no ride takes longer than about a minute and three quarters. Those who enter walk to its station by the beach and get on, the first ones up on the open top deck. The train drives there, waits, and brings everybody back afterwards. In the code these trains are called buses, which they were once. A game only needs `bus: '<stop>'` in its `GameRules`, and enough seconds of `gathers` in its line in `events.ts`: about 60 to get to the station, the ride, and the way from the train to the start. `events.test.ts` sends people there from all over town and checks that nobody is left on the road.

- `src/engine/coach/roads.ts` has the stops (`BUS_STOPS`): where the train stands and the points people pass on foot from there. `express.ts` has the lines (`LINES_TO`). Each is a list of points on the map, and it finds its own height: `CLEAR` metres over the ground and whatever runs below, and down to the ground only at the very end. Lines that start with the same points share their track. To add a stop, add an entry in both. `buses.test.ts` then checks that the line runs into nothing.
- When things stand between the gate and where people meet, give the game a `way` as well. It returns the points to run past, in both directions, with a height where they aren't on the ground.
- `trips.ts` is the timetable. Where the train is follows from the trip and the time alone, like on the railway. It slows down for bends, never turns round, because it has a cab at both ends, and gets there about 20 seconds before the start.
- `buses.ts` moves the people. Whoever can't be at the station in time turns out to have been sitting inside, and gets off with the others. Those who are short of time run faster. Latecomers get off the last bus just after the start: until then their `task` is `dropping`, and a game must not count on them.
- Everybody goes home by train, so a game in a place with a stop keeps the people who are out as spectators, and doesn't call `letGo`.
- Its shots are in `src/engine/camera/busShots.ts`. Where walls stand in the way in the north, a stop is filmed from the south (`front` in `busShot`). When the train is early, the camera leaves it after `LINGERS` seconds.

**The gauntlet** (`!gauntlet`) is an obstacle course in the sea at Wallop Bay, on the coast far to the west of the town. It stands there all the time, and people take the express there: giant mallets, slapping fish, bridges that turn over, giant bouncers, and a slope full of butter with a bell at the top. `src/engine/games/gauntlet/course.ts` has the measurements and works out from the time alone where every moving part is, so the simulation, the camera and the drawing agree on what hits whom. Three, five or seven of its lanes are open, depending on the crowd. `gauntlet.ts` has the rules, with the numbers at the top. How long a round takes goes mostly by the butter: it wears off as people slide down (`BUTTERY`, `WIPED` and `WIPES_OFF`), so sooner or later somebody gets up there.

The course lies inside **the Sea Fortress**: a gate with a drawbridge, towers in the waves, stands on pontoons, and a keep behind the bell with a giant octopus on it. The octopus sleeps when there is nothing to see, wakes up for the start, watches whoever is in front, swings two mallets and turns the wheels of the course. `src/engine/games/gauntlet/fortress.ts` says where everything stands, `src/models/world/fortress.ts` has the pieces, `src/models/octopus.ts` the octopus, and `src/engine/view/games/octopus.ts` what it does. Its arms are bent on the graphics card, from one row of points per arm. `SOLIDS` in `fortress.ts` lists what a camera may not go into or look through, and `src/engine/camera/games/gauntlet.test.ts` checks every shot against it, so add whatever you build there. A game can film its own invitation and countdown with `invites` and `arrives` on its `GameCamera`. A wall painted with `Glow.flood` is lit from its foot at night.

## The arena

There are three battles, on two islands that are always there. `!arena` is a battle royale on Last Laugh Island, far out in the south-west. `!melee`, the Grand Melee, is a free-for-all in the Colosseum, and `!duel`, the Duel Cup, is a tournament there on Arena Island. How a battle goes at a place is a `Venue` in `src/engine/arena/venues.ts`: the ground, how large the field is, where people land, the weapons, the pace of the storm or that there is none, and how long everybody runs for a weapon first. The event line in `sim/events.ts` names the venue. For a battle somewhere else, add an entry to `VENUES` with its own `Grounds`. The height of the ground, the shadows, the sound and the cameras follow from that; its opening shots go in `camera/arenaShots.ts`.

- Those who enter walk to the town square. The airship leaves its mast on Arena Island's shore, and is over the square before the countdown ends. Everybody goes up by rope, rides over the sea, and jumps with a parachute. Whoever can't be at the square in time comes up under balloons.
- Whoever is knocked out dies, and is back at the clinic when the battle is over (see "Dying in events"). Only the winner goes home under balloons.
- Nobody has a mob with them. One that is out when its owner is called goes back into its orb.
- From lift-off to the end a battle has 435 seconds, or the next event would have to wait. The tests check it.
- Where the airship is follows from its current trip and the time alone (`airshipAt` in `airship.ts`), so the simulation, the cameras and the drawing agree. The times are `ARENA_TIMING` and `SHIP` in `battle.ts`, unless the venue has its own (`takes`, `crossing`).
- Fighters used to travel on beams of light. Newborns, and latecomers to games in town, still do: pose `float`, drawn by `shine` in `view/arena.ts`.
- Nothing on the islands may depend on one battle.

### Last Laugh Island

The island is 670 m across. In the middle is Mount Punchline, 53 m high, with three ways up and a stone head on the summit that laughs at everybody. The Red Ravines wind around it, and beyond them lie the Laughing Dunes, Tanglewood, Coldshoulder, the Embers, the Glum Marsh and Nobody's Home. The point of it is that people have to look for each other, so that small fights break out here and there.

- `royale/land.ts` makes the ground: a grid of heights with a square every 4 m, always the same. Whatever is steeper than people can walk is a cliff. `royale/plan.ts` puts trees, rocks, ruins and camps on it. Its rules are per landscape (`biomeAt`). Between battles magic creatures live there, see "Mobs and wild country". The ice of the lake stays clear, because the sky rays land on it.
- `royale/walk.ts` knows which squares are open. `Trail` holds the way to one place from everywhere, and costs about a millisecond. Those to the places worth a look (`haunts`) are kept. For anything else there is `detour`, which only looks around nearby.
- `Venue.wild` is what turns a battle into a search. With it, fighters only notice whom they can see over the land (`sees`), only go for those they can get to (`reaches`), and otherwise wander from camp to camp and towards the noise of fights (`lookAround` in `battle.ts`). They run from the storm in time for the way they have to go on foot (`metres`).
- The fewer people enter, the smaller the part of the island that they come down on (`royaleRadius`, Matthew's wish): 125 m from the middle to the edge with 20 of them, 170 m with 70, and from about 950 on the whole island, out to the ends of its arms (`ROYALE_FIELD`, worked out from the land). It is another part each time, always with the mountain near its middle, so that nobody has to run all across it in the end. Within it they come down as far from each other as there is room for (`royaleApart`). When 60 or fewer are left, many of them have a feeling where the nearest one is (`FAINT` in `battle.ts`).
- The storm stands round the whole island while people jump, and closes in as soon as they fight, so that they have to meet (also Matthew's wish). First it sweeps in to the edge of the field within 14 seconds (`firstStorm` in `storm.ts`), and then it closes more slowly than people run. A battle lasts about three minutes from lift-off with 20 people, three and a half with 70 and five with 1,000.
- The one that the camera waits for at the landing comes down where nothing grows for some metres (`Wild.bare`). Bushes and reeds don't stop anybody, so `isClear` doesn't know about them.
- People have less health here, also Matthew's wish: 60% of what they have in the Colosseum (`HARDY` in `venues.ts`). It works as harder blows, so health still goes from 0 to 100 everywhere and the storm hurts as before.
- The airship doesn't stop. It crosses the field while people jump one after another (`Crossing`), and the first of them fight before the last have landed.
- Four battles in five end on the summit of Mount Punchline, beside the stone head (Matthew's wish). `royaleHeart` in `royale/grounds.ts` decides it when the battle begins, and every circle closes in on that place. The others end on open ground (`openness`) in another landscape. Around small crowds there are hardly any, so those nearly always end on the summit.
- People fight rather than run from the storm (also Matthew's wish). On their way in they stop for anybody they meet while the storm is far enough behind (`meets` in `battle.ts`), and wander towards the next circle before they have to. The last ring is 12 m and stands still for 45 seconds (`ring` in `venues.ts`): in there nobody hides, flees or gives up on anybody, and blows get harder (`DECIDES`). The storm doesn't finish off the last five (`SPARED`). Only when those 45 seconds are over does it close for good, so that every battle ends.
- Weapons lie in heaps all over the island. The better ones are at the camps, which have a flag.
- The best ones come down by parachute as care packages, inside the next circle each time the storm pauses (`sendCrates` in `battle.ts`), but not into the last ring. Each holds one weapon, Epic or Legendary, which is always better than what lies around. The better it is, the riskier (`TREASURES` in `weapons.ts`): it takes longer to open, and people come for it from further away. Whoever is at the lid (`unpack`) stands still, can't dodge and sees nobody coming, and others go for them (`opening` in `fighter.ts`).
- `view/crates.ts` draws them. The weapon floats over its crate with its name, in a purple or golden light, already on the way down. The parachute is gone 1.5 seconds after the landing. Once looted, the crate stays there as an open box with nothing in it. Crates are solid.
- The camera has more to do between fights here: `valleyRig` flies along the valleys, and the 'search' and 'close-call' spots of `report.ts` show people who look for each other, or don't know how close somebody is. The shots are in `camera/royaleShots.ts`. `ElbowRoom` keeps cameras out of the cliffs.
- `view/royaleGround.ts` draws the ground in pieces, so that those out of sight cost nothing. The shape of the coast is in `royaleShoreAt`, and again in the sea's shader in `view/terrain.ts`. Change both.
- After dark one lamp goes along with the camera there (`MOON` in `view/fightLight.ts`).

### The Colosseum

Arena Island is 500 m across, the Colosseum 286 m, and people see it from the beach.

- The floor is a bare circle of dirt, 200 m across. People land in the middle with empty hands and run for the weapons, which stand along the wall all the way round (`armoury`), however many people fight. About one in five stays in the middle and starts with their fists. Then everybody runs back to fight in the middle.
- There is no storm in the Colosseum: Matthew decided against it. A battle there still ends, because people look for each other closer to the middle the fewer are left (`roams`), the last six go for each other from wherever they are (`FEW`), and blows get harder when it takes long (`LONG`), all in `battle.ts`. No crates fall either.
- `!duel`, the Duel Cup, is a tournament with bare hands in the same place. `bouts.ts` draws the rounds: everybody is in a duel, all duels of a round are fought at the same time, each in a chalk ring, and the winners go on. Every round halves the crowd, so 18 people take about two minutes and 1,000 take under four. A duel that isn't over in time goes to whoever has more health left. Blows are harder the more people are left (`harm` of the venue), so that the crowded rounds are short and the final is not. The fighting itself is that of every battle, in `battle.ts`.
- The measures of the building are `COLOSSEUM` in `src/models/catalogue.ts`. The model (`src/models/world/colosseum.ts`) is one slice of the ring, 48 of which stand in a circle. `bayAt` says which slices are gates and which have lost their top. The seats, the ground, the cameras and the fighters all use the same measures.
- Players who are away from chat watch from the stands (see "People in the stands").
- `bowlAt` and `bowlEdge` tell how high the stands are, this far from the middle. `ElbowRoom` uses them to keep cameras out of the stands, so a new shot on the floor needs nothing for that.

## Fighting styles

Nobody picks how they fight. It comes from how they spend their days, and `fightStyleOf` in `src/shared/fighting.ts` works it out.

| Style | Comes from |
| --- | --- |
| Fisticuffs | Everybody starts with this |
| Martial arts | Self-defense |
| High kicks | Running, and half of all the time they have walked in their life |
| Heavy hitting | Mining, Woodcutting, Smithing, Building or Hauling |
| Dirty tricks | Stealth |

- The skill needs level 30 (`STYLE_FROM`), and the highest one counts. From level 60 on (`MASTER_FROM`) the style's best move comes with it.
- Street fights, the arena, the beast attack and fights at sea all take their blows from `src/engine/fight/moves.ts`. In the arena people with a weapon mostly swing that, and now and then use a move of their own that leaves their hands full.
- A blow lands at the times in `lands`, from `near` metres away. The clip of the same name has to touch the other one at that moment, and `models.test.ts` checks it. The sounds follow from the same row, so a new blow needs a row in `MOVES`, a clip in `FIGHTING`, and its name in `FightClip` and in a style.
- No style may win more than another. A slow blow hurts more than a quick one (`weightOf`), and `power` evens out the rest. `moves.test.ts` plays all of them against each other, so change `power` until it passes.
- In a clip, a foot may never pass close by its own hip on the way up. The knee would flip over. Take it around the front or the side.

## People in the stands

Matthew: no made-up crowds at the events, only limited seating for players who have a character but aren't active in chat. So whoever sits in a stand is a real player's character, in their own clothes, and with few of them the seats stay mostly empty.

- `src/engine/sim/stands.ts` decides who sits where. When people can enter an event, everybody who is `asleep` (silent for half an hour) and home gets one of its `SEATS`, 100 over all its stands. When there are more of them than seats, lots are drawn for each event. They stay until 20 seconds after the end, or until their player says something. Residents and test players never come.
- It costs those players nothing and changes nothing for them. To the town they are still asleep at home: `Person.visible` is false, so cameras, sounds and other people take no notice. Only `Person.stall` says where to draw them, with their name when the camera is near enough. Their page says that they are watching.
- `HALLS` there has all the seats of each building, worked out by `arcSeats` and `rowSeats` in `sim/seats.ts`, and `AT` says which buildings an event uses. For a new event with stands, add it to both. The seats in the middle of the front row are taken first, eight in one stand and then eight in the next.
- `src/engine/view/audience.ts` is what they do. The view of each event calls `audience.cheer(hall, mood, stand)` every frame: at 0 they sit and look, at 1 everybody is up and cheering. Leave out `stand` for the whole building. `audience.freeze(hall, true)` stops them dead, which Statues uses.
- To try it, `npm run dev` with `?away=60&event=race` adds 60 players who are away from chat.

## What skills are worth

Matthew: "it should be minimal impact, but at lvl 999 every stat it should be quite skewed. Every event does need to reward players if they spent time specializing in that events main skills." And: "Skills should absolutely influence the events and everything the character does or why would people train anything at all?"

- **Main skills**: `EVENT_SKILLS` in `src/shared/eventSkills.ts` says for every event which skills it rewards, and how much each of them counts. Fights in the street and mob battles are in there too. A new event needs a line, or `eventSkills.test.ts` fails.
- **Knack**: `knack(host, c, event)` in `src/engine/sim/skills.ts` turns them into one number from 0 (a beginner) to 1 (1,000 in all of them). What somebody gains should grow evenly with it, such as `1 - SPARED * knack` tickets in a draw for who is out next. Then every hundred points are worth about the same, roughly one and a half times the chance to win. So 100 points don't show in a single round, and 1,000 win against a crowd of beginners more often than not. That is how it came out, not a number to hit.
- **Good days**: in a contest where everybody does the same until time is up (the dojo, timber), even a little more skill would win every time. `goodDay` gives everybody a good or a bad day, so that skill makes winning likely and not certain. In the derby a beginner can have the big one on the line too.
- **Luck** can't be trained, so no event has it as a main skill, and it never adds more than a little.
- **Measure it** after every change to the rules of an event. This plays it 40 times, with one master among 60 people:

  ```
  node --import tsx scripts/measure-skills.ts race --level=999 --rounds=40
  node --import tsx scripts/measure-skills.ts race --level=100 --heroes=15
  ```

  With skills left out, one of 60 wins 1.7% of the time. Without an event it goes through all of them, which takes several minutes.
- **Outside events**: fishing, mining, chopping, healing, smithing, cooking and hauling pay more with skill. Hauling also earns more at the market and the station (`BETTER_PAID` in `sim.ts`), Mining finds more rich veins (`KEEN_EYE` in `mining.ts`), and a captain's Sailing keeps a ship out of trouble (`STEERS_CLEAR` in `sea.ts`).

## Levels

Everything a character gets done gives experience, and experience gives them their level: one number for the whole character, next to the skills. It has no effect on play, until Matthew decides what it is for.

`src/shared/pace.ts` has every number that decides how fast people get on: `PACE` for experience, gathering and the residents, the curve of the levels (`xpForNext`) and the curve of the skills (`minutesForNext`). Tune it there and nowhere else. `src/shared/levels.ts` works out the rest.

- **Practice gives it by itself.** `gain` adds experience along with the skill, so an activity in `TEACHES`, an event or a fight that calls `gain` needs nothing more. A minute at pace 1 gives 10 (`XP_PER_MINUTE`). Good food and rest count here too.
- **Work that teaches no skill** gets a row in `WORK_PACE`, such as `work: 1`.
- **Something finished**, such as a delivery or a building, calls `sim.earn(c, xp)` once, on top of the above. Think in minutes of ordinary work: ten of them are 100. If the way there teaches no skill, pay for those minutes as well. Code that gets a host instead of the `Sim` needs `earn: (c, xp) => this.earn(c, xp)` in it.
- **Prizes** give experience by place, 50 for taking part up to 300 for gold, and 150 to each member of a winning team, in `prizes.ts`. A new event needs nothing.
- `gain` and `earn` apply `PACE` themselves, so write all amounts as if it were 1. At the moment people get half of them.
- Every level takes more than the one before, and 99 is the highest. Working without a break, level 10 takes about 14 hours, 20 about 100, 50 about 4,000, and 99 decades. Joining every event halves that.
- A point in a skill takes 3 minutes at first, an hour from about 160 on, and most of a day near 1,000. So 100 takes about 27 hours of that one thing.
- Residents never go offline, so they get a tenth of the experience and practice (`PACE.residents`). Without that nobody could keep up with them.
- `RESIDENTS` in the same file is how many of them live in the town. About two in five take part in an event, so 150 of them make for 50 to 85 in each. Nothing limits the entries, so nobody takes a player's place. A saved town gets the new ones at its next start.
- `earn` also tells the ticker about each new level of a player, and the cameras about every fifth. For residents it is only every fifth. Don't announce it yourself.
- Only `character.xp` is saved. `levelAt(c.xp)` gives the level, so never store one. `profile.level`, `Person.level` and `NameTag.level` have it ready for the website and the screen. A new curve moves everybody at once.
- A test that needs a new point or level sets `progress` or `xp` just below it, rather than waiting for it.

## Name tags

A name tag is a level in a white circle over the left end of a white label (`src/ui/panels/nameTags.ts`, `levelBadge.ts`). Players have a bold name on white, residents a thinner one on grey. The ring around the circle shows a faith: `NameTag.faith` and `BrawlFighter.faith` are written on the badge as `data-faith`, and a rule in `styles.css` gives each of them its `--ring`, which takes any CSS background. Without a faith the ring is grey. The ring is 6 pixels wide, so bold colors and coarse patterns show, and fine ones don't.

## News ticker

`src/engine/sim/ticker.ts` holds what is waiting to be shown, and only chooses a line once there is room for it on the screen. There is room for one every seven seconds or so, and a busy town makes far more than that, so most small news is never shown. It is still in the diaries.

- `PRIORITY` in `src/shared/gameEvents.ts` is the order: events, big news, milestones, progress, players' everyday catches and meals, and then filler. What residents do counts as filler unless it is big. `emit` sees to the last two by itself (`newsworth` in `sim.ts`).
- When nothing at all is waiting, `nextNews` in `sim.ts` makes a small true fact on the spot, so there are no empty stretches.
- Big news is dropped after two minutes, and small news after 45 seconds (`FRESH_FOR`). Nothing may be kept for ever, or the ticker tells old news after a break.
- An announcement that stops being true gets `until`, a time, or `during`, the event that it is about. Don't write a countdown into one, because a line takes 20 seconds to cross the screen.
- Every stream page that is open gets the same lines, whichever of them asks. A page keeps one at most (`Mirror`), so one that runs slower skips lines instead of falling behind.

## Materials

Whatever people gather to use later (wood, ore, raw fish) is a row in `src/shared/materials.ts`, and `character.materials` counts how many they have. In the simulation, `keep` adds what somebody gets out of their work, `gather` adds an exact number, and `spend` uses some up. People are paid for everything they gather, but keep only the part in `PACE.gathering` (half), so use `keep` for a new kind of gathering. They are saved and sent to the website by themselves, so a new material needs only its row. A street fight can't take them.

Stone comes from the mine: every load of ore brings up a block or two along with it. Logs and stone go into whatever the town is building, see "What the town builds".

## Finds

Whatever someone finds or wins is theirs at once, but they hold it up for everyone before they wear it. `startShow` in `src/engine/sim/sim.ts` runs that, `src/engine/view/finds.ts` draws the floating item, and `lootShot` in the camera director films it. To hand somebody an item in the game, use `reward`, which queues it for them to show off.

## Weapons put away

`gear.held` on a character is what they have chosen. `Person.gear.held` is only what is in their hand right now, and `src/engine/holding.ts` decides that: nothing in everyday life, their own weapon in a fight at sea, whatever a game says (`Player.held`), an umbrella in the rain, a lantern in the dark. One in four of those with a weapon in `SLUNG` (`src/shared/items.ts`) wears it on the hip or the back, drawn by `src/models/people/slung.ts`. A new game or fight in which people use their own weapon has to set `held` itself, as the beast attack does.

### The cheese roll

`!cheese`: a wheel of cheese goes down Cheese Mountain and everybody runs after it. The first over the line wins, and whoever is still running is ranked by how far they got.

- Cheese Mountain is there all year. `src/engine/sim/cheeseHill.ts` has its shape and all measurements that more than one file needs. Places on it are metres down the run (`s`) and metres to the right of its middle (`u`). Everything on the right is high (crags, the fall of milk), everything on the left is low, because the cameras look in from there.
- The run itself is `HILL` and `PROFILE`. The race is balanced for it, so measure rounds again when it changes. Keep it free up to 13 m from its middle. `cheeseRoll.test.ts` checks that nothing solid stands there.
- Runners go up by a cable car of its own, from a station north of the houses over the hills to `LANDING`, on the south side of the castle, and walk through the yard to the gate. Whoever is later than that comes out of the door of the keep. Afterwards everybody walks home from where they are: down the run, out of the bowl and over the railway to the sky tower (`src/engine/sim/cheesePath.ts`).
- What stands on it is in `src/engine/sim/places/cheeseMountain.ts`, with models from `src/models/world/cheeseMountain.ts`. The ground shader in `view/terrain.ts` paints the cheese, its holes and the stripes of the lawn.
- `src/engine/view/games/cheese.ts` moves the wheel, which waits in the castle gate between races, fills the stands, and lets the mousetrap go off once somebody has won. `cheeseMilk.ts` is the milk.
- `src/engine/games/cheese/cheeseRoll.ts` is the race, with the numbers to play with at the top. Leaders trip more often, and whoever is behind runs a little faster. The cheese never stops on the way and is always the first at the bottom (Matthew asked for that): `AHEAD` says how far in front of the leader it wants to be, and `SLOWEST` how fast it rolls at least. On the upper ledge the leaders pass it, and it ploughs through them on the steep part below.
- `wheel.ts` works out where the cheese is from a few legs that are planned ahead, so the page can draw it smoothly. Should the page not hear from the town for a moment, the cheese rolls on.
- It is filmed like the real one at Cooper's Hill: wide, with the cheese and the whole field in one picture, which Matthew asked for. The main camera never leaves that (`holds`), and falls and faces go to the small one. `WIDE` in `camera/games/cheese.ts` has the shots, and `NEXT` says which of them have a clear view on which part of the hill. `cheeseRoll.test.ts` checks that the cheese and the runners are in all of them.

### Statues

`!statues`: a giant scarecrow stands in the Harvest Cathedral with its back to everybody, and they creep up on it. When it looks round they freeze, and so does the audience. Whoever moves is thrown back to the start, and the second time through an arch into the side aisle, which kills them (see "Dying in events"). The first to touch it wins.

- The Harvest Cathedral (`src/engine/sim/crowField.ts`) is a ruin on Crow Field, off the coast road in the west, there all year with the scarecrow in it. Everybody walks there; only those who can't make it in time come down from the sky. Places in it are metres from the starting line (`s`) and metres to the right of its middle (`u`). The field that the game is played on ends at the hedges between the pillars (`half`).
- It is put together in `src/engine/sim/places/crowField.ts` from bays of 9 m. The two strings in `BAYS` say what is left of each bay on either side: whole, one half, or gone. The pieces are in `src/models/world/cathedral.ts`.
- `src/engine/view/games/cathedral.ts` has the glass of the round window, the light on the walls at night, and the crows, who take off whenever the scarecrow moves its head.
- `src/engine/games/statues/statues.ts` has the rules, with the numbers to play with at the top. `CATCHES` is the share of people that each kind of look catches, by lot. The pace of the creeping is worked out before every stretch, so that a round takes about two minutes with any crowd.
- `gaze.ts` works out where the scarecrow's head is from a few moments that are planned ahead, for the drawing, the cameras and the sound alike.
- The music is a record, as in musical chairs. It stops at `stopsAt`, and then there is silence (`src/audio/statues.ts`).
- The silly poses are the clip `statue` in `src/models/people/clips.ts`. For another one, raise `STATUES` in `catalogue.ts` and add a case.

### The bull run

`!bulls`: a pen opens at the station, and everybody runs ahead of the herd through the streets, round the back of the town hall and up a lane to the Bullring. People get tossed, trip, dive into bushes and climb lamp posts. Those who are tossed or trip die (see "Dying in events"), and the others look on. The last few burst into a full ring with the herd behind them, and run round and round in it until only the winner is left.

- `src/engine/games/bulls/herd.ts` has the route, as metres along it (`s`) and to the side of its middle (`u`). The whole run of the herd is planned at the start, so the rules, the camera, the drawing and the sound all work out where a bull is with `bullAt`. The herd stops to eat the flowers by the town hall. The route ends in circles round the ring: from `LOOP` on, every `ROUND` metres is one more time round.
- The lane to the ring goes over the hills. The last number of each point in `LANE` (`herd.ts`) is its height, and `land.ts` cuts and fills the ground to meet it. So whatever stands or runs on the route has to take its height from `onRoute`, never 0. The country road that crosses it comes down to `ROAD_CROSSING`, which `countryRoads.ts` sees to, whatever `plan-ways.ts` says. After moving the ring or the hills, give the lane new heights: `bulls.test.ts` checks that nobody sinks into the ground and that it is nowhere steep.
- `ring.ts` says where everything in the Bullring is: the sand, the fence, the alley behind it, the seats, the gate with the giant bull on it, and what a camera can't look through. `src/engine/sim/places/bullring.ts` puts it up, and `src/models/world/bullring.ts` has its two models: one slice of the ring, and the gate.
- `bullRun.ts` has the rules, with the numbers to play with at the top. Lots are drawn for who is out next, at a pace that depends on how many should be left by then, so a run takes just under two minutes with any crowd.
- `src/engine/sim/pasture.ts` is the field by the windmill where the bulls live between two runs.
- Keep the streets on the route and the lane to the ring (`BULL_LANE`) clear. While a run is on, `Game.blocks` makes people in town wait before they cross, and the cars and the bus stay away.

### The tomato fight

`!tomato`: two lorries tip a load of tomatoes into the square and everybody throws at everybody. The third splat puts you out. Whoever is out sits in the pulp and still throws now and then. The last one left wins, and the others are ranked by how long they lasted.

- `src/engine/games/tomato/tomato.ts` is the fight, with the numbers to play with at the top. Halfway through the tomatoes run out and one more lorry comes, with umbrellas for some. Later a giant tomato rolls round the monument, and the last two fight it out on the step of the fountain. The fountain washes off one splat for those who jump in. Running gets people out of the way, and Weapons makes them hit.
- The more people join, the further the fight spreads: close round the fountain with a few, nearly to the ends of the square with a thousand (`reachFor` in `yard.ts`). Those who are out sit round the edge of it.
- `yard.ts` works out where the lorries, the heaps and the giant tomato are from the time alone, so the rules, the picture, the cameras and the sounds all agree.
- `Person.stain` is how much tomato is on somebody, from 0 to 1. The people's own shader draws it, so a thousand of them cost nothing extra. The splats on the ground are painted into one picture that lies over the square (`Pulp` in `view/games/tomatoProps.ts`), so they cost the same however many there are.
- In a round of more than 50 people, those who are out go and sit along the edge, so that they don't hide the rest.
- When somebody has won, the fountain washes the square and everybody in it. No cars drive during the fight.
- In summer it is a water balloon fight (`!balloon`), and in winter a snowball fight (`!snowball`). All three commands work all year. The rules, places and timing are the same. The season at the start decides, and it stays what it was announced as even if a new season begins meanwhile. `kinds.ts` has the words, `view/games/tomatoLooks.ts` the looks, and `src/audio/tomato.ts` the sounds. The splats on people and on the ground have a version of each in their shaders (`SPLATS` in `src/models/kit/material.ts`, `PULP` in `tomatoProps.ts`). To see one: `?season=winter&event=tomato`.
- Any event can have another name and command in some seasons: `seasonal` in `src/engine/sim/events.ts`. A game reads the season from `host.season`.

### The tug of war

`!pull`: the town splits into two sides on one enormous rope that goes from one edge of So Long Canyon to the other, 64 m above a river. Best of three. The rope goes back and forth all the time, and whoever runs out of ground under their feet goes over the edge and dies at the bottom (see "Dying in events"), on either side. A few hang on to the rope with nothing below them, until they lose their grip or are swung back. A side has lost the round once the front third of its rows has gone, and the deciding round takes everybody who is left. The whole winning side shares the prizes, those who fell earlier too, and the strongest one still standing runs to the edge for the camera.

- `src/engine/games/pull/field.ts` works out how many lines of people there are, how far the rope has to come (`needOf`) and how far the winners run off with it, from the numbers of people. The simulation, the cameras and the drawing all use it.
- `pull.ts` has the rules, with the numbers to play with at the top. How each side is doing wanders about by luck. After half a minute the side that is behind loses its strength, so a round always ends. A side pulls with the share of its people who are still on their feet, so having lost a few rows is no handicap, and whoever lost the last round gets a little help. Late entries go to the smaller side.
- The two sides heave by turns, once every `BEAT`. The animations, the rope, the shouting and the tune keep the same time.
- **So Long Canyon** is a place in the wild in the far west, without any stands. `src/engine/canyon/land.ts` has its shape: the two table lands, the river and its bends (`bendAt`), how far away the edge is (`rimAt`), the ledges in the rock, and the arch of rock south of the field. Everything on the field is given as `along`, metres to the east of the middle of the rope, and `across`, metres to the south. `src/engine/view/canyonGround.ts` draws it, in rows with a point at every ledge, because the usual grid would make steps of the cliffs.
- The express stops on the east side and climbs up there along `src/engine/canyon/road.ts`. Half of the people walk over the arch to the other side, so these trains come earlier than others (`FAR_WALK` in `coach/buses.ts`). `route` finds the way along the edge between any two places up there. `groundHeight` is the top of the arch, and `groundBelow` is for something in the air that can be under it.
- The Titans’ Pit, where this was held before, is still there to look at: `src/engine/sim/titansPit.ts` has its measurements, `src/models/world/titans.ts` its models, and `src/engine/view/titans.ts` what moves there.

A game camera can show off its place with a flight of its own: `invites` for the invitation, and `arrives` for the countdown (`src/engine/camera/games/index.ts`). A place that needs more light after dark than its lamps give goes in `ROOMS` in `src/engine/view/fightLight.ts`, because a second light would slow down everything on screen.

Any game can use what was made for this one: `dress` on a player puts them in other clothes while it lasts, `stained` on a character keeps them dirty for a while afterwards, and `duel` in `board()` shows two sides across the top of the picture.

### The big shred

The Deep End is a skatepark in a giant drained seaside pool, on the south-western coast (`!shred` enters the event, `!skate` sends somebody there at any other time). Everybody drops in at once. Whoever falls, or is bowled over by somebody who does, slides down the plughole and is spat out of a pipe into a bath of foam. Half way the giant tap opens and those who are left have to keep going round on the wall above the water. After that the tiles are wet. The last four ride down the diving tower for one jump each, and three rubber ducks decide.

- `src/engine/skate/pool.ts` has every measurement: the bowl, the water, the tower and its ramp, the tap, the pipe. The rules, the cameras, the models and the sounds all take them from there. `profile(q)` gives a place on the tiles, `q` metres from the plughole along the surface, and `round(a, r, y)` a place round the middle.
- `src/engine/skate/skater.ts` moves one skater. The event (`src/engine/games/skate/skate.ts`, numbers at the top) and everyday skating (`src/engine/skate/park.ts`) share it.
- A round takes about 165 seconds with 16 or with 1,000 people, because the number still rolling follows a curve and only who falls next is left to chance. Running and Toughness make somebody less likely to be that one (`SPARED`), and in the final they dare harder jumps (`DARES`).
- Everything at the pool belongs to its view (`src/engine/view/games/skate.ts`), and stands there all the time. A street camera inside the bowl would end up under the tiles, so the director uses `skaterRig` for anybody in there.
- Try it: `?event=skate&crowd=200`, or `!skate` in the pretend chat.

### The town race

`!race`: one lap round the whole town, over the hurdles. The first over the line wins, and whoever is still running is ranked by how far they got. `src/engine/games/race/race.ts` has the rules, with the numbers to play with at the top. Bold people go out fast and fade, patient ones save something for the home straight, leaders trip more often, and whoever is behind gets a little help. When a train comes, everybody who isn't across the rails yet has to wait for it.

It starts and finishes in the Town Stadium, which stands at the eastern end of town all year:

- `src/engine/run/stadium.ts` says where everything in it is: the straight stand and the curved one, the gates over the track, the arch over the line, the tower with the golden shoe, the seats, and what a camera can't look through. `src/engine/sim/places/stadium.ts` puts it up from the models in `src/models/world/stadium.ts`.
- `src/engine/view/stadium.ts` has what moves: the flame, the board over the line, and the mood of the people in the stands. Another event that comes through the stadium calls `hostInStadium({ mood, lines, racing })` every frame from its `GameView`, which sets the mood and writes on the board, and `hostInStadium(null)` when it isn't being played.
- Cameras on the track have to stay under 5 m at the arch and under 8 m at the gates.

### The triathlon

`!triathlon`: once round the giant clockwork whale in Whale Bay, by bike along the coast road to Saltmere and back, and on foot round the town into the stadium. The first over the line wins, and whoever is still on the way is ranked by how far they got. It takes about three minutes with any number of people.

- `src/engine/games/triathlon/course.ts` has everything about the course as numbers: the deck, the racks, the whale, the lines that people swim, ride and run along, and where it is easy to fall. The simulation, the models, the cameras, the view and the sounds all use it. `onCourse` and `FROM` turn metres from the start into a place and a part of the race.
- `triathlon.ts` has the rules, with the numbers to play with at the top. The run is the town race from `run/pack.ts`, with its hurdles and trains. Swimmers and riders get past each other with `flow.ts`, which works along any line. Out in front it is a little harder and behind a little easier, so the lead changes 5 to 20 times in a round.
- The whale and its tail are there all year (`PLOTS.whalebay`), and the tail comes down every `TAIL.every` seconds whether anybody swims there or not. `tailAt(time)` tells where it is, so nothing has to be sent.
- Everybody has a bike of their own in the racks, and `bike` on a player says where it is: in the rack, pushed, ridden, on the ground, being mended or on the heap in the bike yard (`PLOTS.bikeyard`). There are places for 896, and with more than that the rest stand in between.
- Bikes keep to the left of the coast road, because people walk there too.

### Paintball

`!paintball`: teams of the same size run to bases spread out in a circle, and one hit is the end of you until the round is over (see "Dying in events"). The last team standing wins. It is played at the Paint Works, a ruined paint factory in the hills past Saltmere that is there all year.

- `src/engine/games/paintball/field.ts` has the field: everything to hide behind, the teams, the bases, and how far out people play. That is one of four distances (`FIELDS`), and at each of them ten forts stand all the time, so that two, three, four or five teams always find one at their base. What a team adds to its fort is in `base()` in `view/games/paintball.ts`. A cover is made of round parts, each with its own height, and shots pass over the low ones: keep them in step with the model. `teamsFor` tries 5, 4, 3 and 2 teams, and takes the first number that divides the players evenly. When none does, one resident is asked to join (`recruit` on the host).
- `paintball.ts` has the rules, with the numbers to play with at the top. How many should be left by now decides how likely a shot is to hit, so that a round takes about as long with any crowd. No shot goes through anything, and a team with fewer people left aims a little better.
- People come and go by express. `wayFromGate` in `field.ts` finds the way round everything between the gate and any spot in the field.
- The whole winning team shares the prizes, also those who are out. The best shot who is still standing steps forward for the camera.
- The factory has a plot in `plots.ts` and is put together by `buildPaintWorks` in `places/splatter.ts`, from the models in `models/world/paintWorks.ts` and `splatter.ts`. Move it with `PARK` in `field.ts` and its plot together.
- Each team has a fifth of the walkway for its supporters, and a chimney that smokes in its colour until the last of the team is out. At night, `view/fightLight.ts` lights the field with the lamp that otherwise hangs over street fights.

### The cook-off

`!cookoff`: five, four, three or two teams put out as many dishes as they can in the Gorgon's Kitchen, a stadium in the shape of a giant copper pot with a labyrinth of stoves in it. Gorgon Ramsay, a chef with snakes on his head, walks round in it. When his snakes hiss, everybody hides, because whoever he sees turns to stone and is wheeled out. The team with the most dishes wins, all of it together, and three of its cooks who are still standing show him what they have made.

- `src/engine/games/cookoff/kitchen.ts` has the plan of the labyrinth, the way from anywhere to anywhere in it (`route`), and what can be seen from where (`sees`): fridges, ovens and shelves are always in the way, low counters only hide who ducks behind them. The simulation, the models and the cameras all use it.
- `gaze.ts` works out from a few numbers and the time where the chef is, where he looks, and where every cart is. He plans each walk and each glare ahead, so that his glare, the hiss, the camera and the rules never disagree. Only those numbers are sent.
- `cookoff.ts` has the rules, with the numbers to play with at the top. How many should be left by now decides how many are too slow in each glare, so that a round takes two to two and a half minutes with any crowd, and no team ever loses its last cooks. Every team cooks in an equal share of the round (`homeOf`), and the chef is drawn to those who have lost the fewest (`FAIR`), because otherwise the teams at the edge nearly always won. `TEAM_PLAY = false` turns it into everybody for themselves, until three are left.
- `menu.ts` has the names of the dishes and everything that he says.
- The stadium has a plot in `plots.ts` and is put together by `places/cookoff.ts` from `models/world/gorgon.ts`. Move it with `KITCHEN` and its plot together. The chef (`models/gorgonChef.ts`, moved by `view/games/gorgon.ts`), his lid, the carts and the serving counters are only there during the event.
- `crew` on a person puts them in a cook's hat and apron of that team, and `stone` turns them to stone, from 0 to 1. Any game may use both.
- The main camera stays with the chef from above (`holds`), and the second one is down in the lanes with the cooks.
- Try it: `?event=cookoff&crowd=60`, or `!cookoff` in the pretend chat.

## Prizes

`src/engine/sim/prizes.ts` says what an event pays, with the numbers at the top. Every event uses it, so a new contest in `events.ts` needs nothing here.

- The pool is 400 coins and 15 more for everyone who joins. The first three get a medal and an Epic, a Rare and an Uncommon item. The champion of the arena has a 30% chance of a Legendary instead.
- After the medals it goes by percentages: 60 coins and an ordinary find for the top 5%, 30 coins for the next 5%, and 10 coins for everyone else who was there. Each part rounds up, so an event with ten people still has somebody in all of them.
- What is left of the pool goes to the medals, split 50/30/20.
- **A game between teams** pays by team. Matthew decided that the winning team gets the prizes and that they are split evenly. Everybody on it gets a gold medal, the same coins, 150 experience and an ordinary find, and everybody else the prize for taking part. The game sets `team` in its result to the name of the team, with all of its people in `places[0]`, and `Sim.payTeam` does the rest. Paintball and tug of war do this.
- Someone without a score, such as an angler who caught nothing, only gets the prize for taking part.
- `Sim.payOut` ends an event from a list of everyone, best first. `Sim.award` pays one person, `Sim.results` is what the screen shows afterwards, and `Character.medals` counts what they have won. A street fight can take the coins, but never a medal.

## Saved characters

With a real channel and the database key in `town.env`, the town saves everybody who changed to Supabase twice a minute and once more when it stops, and brings them back before it opens. `src/engine/sim/save.ts` decides what is kept: add a new plain number to its list. What belongs to the town rather than to a person goes in `SavedTown` in the same file, by way of `Sim.saveTown` and `Sim.restoreTown`. `server/saves.ts` does the sending, and the one named `save_characters` in `supabase/migrations/` has the rules on the other side.

- The town doesn't open until it has the characters, so it needs the internet to start. Losing the connection later is harmless: changes wait for the next save.
- After a crash or a power cut, up to half a minute is lost, and the next start waits up to 25 seconds to be sure the old town is gone.
- Only the town that started last may save. A version from before saving can't connect to the database any more once there are saves. To go back to one, or to start with an empty town, delete everything in `private.saves` first.
- Pretend chat is never saved.
- `pace` in a save says that it is from after skills and levels were slowed down. `fromOldPace` in `skills.ts` moves anybody without it over, once: players keep their skills and half their experience, up to level 10, and residents get the skills that the same practice gives now.

## Seasons and weather

`src/engine/sim/climate.ts` works out the hour, the season and the weather from the town's age and nothing else. The age is saved, so all of it carries on after a restart. A day lasts 16 minutes and a season 10 days, which is 2 hours and 40 minutes. How likely each kind of weather is per season is a table in the same file.

- For trying things out, end the page address in `?season=winter&weather=snow&hour=20`, or use the "Season" and "Weather" buttons in the pretend chat. The weathers are `clear`, `cloudy`, `windy`, `fog`, `shower`, `thunder`, `snow` and `blizzard`.
- `view/sky.ts` does the light and the haze, `view/terrain.ts` the snow, puddles and leaves on the ground, `view/weather.ts` whatever falls through the air, and `src/models/world/foliage.ts` the colours of leaves.
- Falling leaves, petals and fireflies only show within about 20 m of the plants they come from, so never out at sea. `src/models/world/drift.ts` keeps count of every plant that is added to the field, and `gives` in there says which plant gives what. Nothing needs to be done for new places.
- During an arena battle the sky clears, because the battle has a storm of its own.

## Walking and standing

- **Routes** (`src/engine/sim/lanes.ts`): everybody keeps right, in a lane of their own, on the pavement where there is a road. The shortest ways are worked out once, when the town opens.
- **Making room** (`crowd.ts`): five times a second a walker looks a few steps ahead, and steps aside or slows down. They only ever move sideways from their route, so nobody gets stuck. In a very big town each of them looks less often, which keeps the cost in check.
- **Places to stand** (`standing.ts`): the spots in `world.ts` go first, then the free ground around them. Only when a place is completely full do people squeeze in together. A new path or spot in `world.ts` needs nothing here.

## The land and its places

`src/engine/sim/land.ts` has the height of the ground anywhere, for the simulation and the pictures alike. `plots.ts` lists the level ground that is set aside for places, `rail.ts` the railway's line.

The mainland is a continent of about 41 km², more than 10 km from coast to coast. `src/engine/sim/coast.ts` has its outline: a list of points round all of it (`SOUTH` and `AROUND`), the coves with a sandy beach (`COVES`), and the rocks in the water (`STACKS`). Everywhere else it ends in cliffs.

- `offCoast(x, z)` is how far out to sea a place is, below 0 on land, and `shoreAt(x)` where the water begins in front of the town. The height of the ground, its colours, the surf and the sound of the waves all go by them, so moving a point of the outline moves everything.
- Only right in front of the town, where the pier stands, does the water begin at `SHORE_Z`. Nowhere else does the coast run straight, and it should stay that way: `coast.test.ts` checks how much it winds. Keep it at least 15 m away from anything built on land. What stands in the water is on a list in the test.
- **`atlas.ts` says where on the mainland every place out of town lies.** Each was measured on a sheet of its own, as one rigid piece, and its line in `SHEETS` says how far that sheet is moved. `sheet('canyon').at(x, y, z)` turns a point on it into one in the world, for buildings, paths and cameras alike. So write the numbers of a place on its sheet, and never as they are in the world. After moving a sheet, let the coast, the lines of the express (`coach/express.ts`) and the peaks (`bareLand.ts`) follow, and run `npx tsx scripts/plan-ways.ts`, which lays the railway and the country roads over the hills again and writes them into `ways.ts`.
- **Two places for big events are never next to each other.** `atlas.test.ts` wants at least 900 m between any two of them, outside the town. Leave open country between them.
- No island is round or square. The mainland has great bays, two peninsulas in the north, and arms that reach far out. Keep it that way: when a place needs land, let the coast bulge out there rather than filling up a bay.
- The other islands get their outlines from `src/engine/sim/shores.ts`: `shoreOf` takes a size and a list of arms, bulges and bays, each a direction, how far it goes and how wide it is. The ground, the trees and the shader of the sea read the same table. Things stand on those islands, so a bay may only go where there is room, and arms where there is open water.
- Trees and rocks on the capes and along the cliffs near the town are in `places/coastline.ts`. They grow only where nothing else is.
- **The world is laid out once** (`theWorld()` in `world.ts`), and every town and the page share it. So nobody may change anything in it later.

### The country between the places

`src/engine/sim/country.ts` says what the continent is like away from the places. All of it follows from the position alone, so nothing is stored or sent.

- **Regions**: fourteen kinds of country, from the Great Forest to the Snowfields (`RegionId`). `regionsAt` gives the ones that meet at a spot and how much of each. The hills (`rolling`), the colours of the ground (`view/groundColors.ts`) and what grows there (`view/plants.ts`) go by them. `landscapes.ts` has their names and says which of them creatures live in.
- **Rivers and lakes** are in there too, as lines and shapes. `toFresh` is how far the nearest fresh water is. The sea shows through at their bottom, so they lie at the height of the sea.
- **Settlements** (`SETTLEMENTS`): 57 of them, 9 small towns, 16 hamlets and 32 lone farms with a house or two. `places/villages.ts` builds their houses, barns and gardens, and a road leads to each. Their front doors have numbers of their own from `doorOf(settlement, house)`, 20 for each settlement, because homes are saved by that number. So only add settlements at the end of the list, and houses at the end of a settlement. `settlements.test.ts` has the list.
- About 60 of the 150 residents live out there and go about their day near home. Players keep their homes in the city, and newcomers may also get one in a small town.
- **Country roads** (`countryRoads.ts`) join everything on the mainland. `roadAt` finds the nearest one, and `alongRoads` the way between two places. Bridges over rivers make themselves.
- **Things to come across** (`places/landmarks.ts`): about 120 of some 23 kinds, such as stone circles, watchtowers, a giant laughing head and scarecrows at tea. They stand beside roads, rails and trodden paths and keep clear of everything else. To add a kind, add an entry to `KINDS`. The wide shots film the first of each kind by themselves.
- **Flocks** of sheep and cows graze round the settlements (`places/flocks.ts`). They aren't simulated: `view/flocks.ts` moves them, and only within 420 m of a camera.
- **Seeing for kilometres**: a tile of ground is 512 m wide and comes in two versions, in full up to 2.2 km from the camera and a simple one beyond. A worker makes them (`view/ground.worker.ts`), so the page never stops for it. Near the town that takes a few seconds after the page opens, and `Show.ready()` waits for it. Wild trees and bushes are made together with the ground they stand on, in groves of 128 m, and are drawn as in "Trees far away" below. The simulation knows nothing of them, and people walk through them, so anything to bump into belongs into the plan of the world.
- **What grows in each landscape** is a table in `view/plants.ts`: `GROWTH` for woods, open land and thickets, `LINES` for the hedges, walls and fences, `ROWS` for the trees along roads. The plants themselves are in `src/models/world/wayside.ts` and `nature.ts`.
- **Fields** (`view/fields.ts`): one pattern of fields lies over the whole continent. Farmers plough it round villages (`ploughed`), and further out it is pasture (`grazed`). The shader in `terrain.ts` paints the crops with the same formulas and the same `dice`, so change both together, or hedges end up in the middle of a field.
- **Grass and flowers near the camera** (`view/cover.ts`): up to 900 tufts for every 16 m, within 92 m of a camera (further through a long lens), in two drawing calls. The worker of the ground stays alive to make them (`view/cover.sow.ts`), in the colours that the shader gives the ground there. `REACH` and `MOST` are the numbers to lower if a graphics card can't keep up.
- Leave wild country without buildings and roads in every region, because the creatures for `!tame` live there.

### Building a place

Each place out of town, or with a plot of its own, is built by one function in `src/engine/sim/places/`:

- It gets a `Builder` (`put`, `node`, `link`, `track`, `spot`, `extra`), its `Plot`, and the path node of its gate. Read positions from the plot, never write them out, so that a plot can move.
- `spot` gives somewhere to stand and do what the place is for. `extra` is for any second list, such as tables.
- To add one: a plot in `plots.ts`, a `PlaceId` and its name in `src/shared/layout.ts`, a shot in `PLACE_SHOTS`, a file here, and a line at the end of `places/index.ts`.
- Front doors come before all of this, because their node numbers are saved with the characters. New nodes go after them.

## Cooking and meals

`src/engine/sim/cooking.ts` has the recipes, prices and odds. `RECIPES` lists the ways to cook by level; add one there and it works.

- Whoever fishes keeps up to 10 of each fish in `materials`, on top of the coins. `!cook` uses up one per dish, the hardest that the cook can manage. Without fish it is vegetables, which make weaker meals.
- Dishes wait on the kitchen's counter, which isn't saved. They get cheaper while they wait, and the oldest goes when there are more than 60.
- `!eat` is an errand like `!bank`: they eat and go back to what they were told to do. `fed` and `fedUntil` say how much faster they learn every skill, and until when.
- The kitchen pays the cook half the price at once, and half of what the eater pays later. There is always a free bowl of soup.

## Healing and the clinic

There are four clinics: one just west of the square, one beside the windmill, one past the forest and one on the beach by the stone bridge. `src/engine/heal/clinics.ts` lists them, with how many people come back at each after an event. For another one, add a plot to `PLOTS`, a row there and one in `PLACES`, and link its gate to a path in `sim/world.ts`.

`!heal` makes somebody a medic at the first of them. When that one is full, they help out at the others. Between rescues they practise on straw dummies or mix medicine, for a small wage. That and every rescue teach Healing. The rules are in `src/engine/heal/clinic.ts`.

- Somebody who has been knocked out in a street fight stays down for 2 to 4 minutes. As soon as the fight is over, the two medics who have waited longest run out with the stretcher, players before residents. They try to bring the patient round on the spot, which works more often the better they are, and otherwise carry them to a bed in the nearest clinic. With both ways most patients are up again within about a minute. A medic who is alone goes without the stretcher.
- Each of them earns 12 to 30 coins for a rescue. Beginners drop their patient now and then, which costs a few seconds and nothing else.
- Medics only set off when they will be quicker than waiting. While somebody is a medic on duty or a patient, `Character.care` is set and nothing else moves them; new orders wait until the rescue is over. An event may take anybody out of it at any time (`Clinic.leave`), and the others go back to their own lives from where they are.
- In the beast attack some of those who land hard are out cold for 14 to 24 seconds. Defenders who are medics in everyday life look after them there, and if there are too few, the residents who know most about it do. Each person they get back into the fight counts for as much as 45 damage in the ranking. Their share is part of what `expected` in `beast.ts` was measured with.
- The page draws a stretcher from `TownStatus.stretchers`: between two people who hold it, or on the ground.

## Smithing and tools

`src/engine/sim/smithing.ts` has everything smiths can make in `BLUEPRINTS`, with the level and the materials it takes. Add a row there and it works. `src/shared/tools.ts` says how much faster each tool is.

- `!smith` first makes a better tool for themselves, then things they don't own yet, then whatever sells. Without ore or logs they work with the forge's scrap. A piece can crack, which costs a third of its ore and all of its logs.
- A rod, axe or pick belongs to a character like money does: it isn't worn, never breaks, and only a better one replaces it. `toolBoost` is how much faster they gather. It does not count for the score in a contest.
- Weapons they already own go to the arena's `rack`. When a crate is packed, a smith's weapon takes the place of an ordinary one of the same grade, so smiths change whose name is on it, not how strong the fighters are. `signed` puts the name in the ticker.
- Armor and tools go on the `shelf`, where `!shop` buys one thing and goes back to work, an errand like `!bank`. Nobody spends more than half of what they have. The smith gets half of the price.
- The shelf and the rack are saved with the town. Makers are kept by the key they are saved under.
- The hammer, the sparks and the steam follow the clips `forge` and `quench`, and `src/engine/view/forge.ts` knows where the anvil and the tub are from a smith's feet. Whoever has no anvil of their own waits with empty hands.

## The trains

Eight trains go round the middle of the continent on one long loop, evenly spaced, and stop in town, at Barleywick, at the mountain station by the mine, at the Deep End and at Saltmere. The mine can only be reached by train. These are for everyday life: events have the express. Where people may cross the rails on foot is worked out in `crossings.ts`, from the paths and roads that go over them: everybody waits there when a train is coming.

- `src/engine/sim/transit.ts` says where each train is at a given time. It is all worked out from the time, so every page sees the same trains, and the cameras can plan ahead.
- `riders.ts` takes people along: waiting on the platform, getting on, riding and getting off. The seats in the open carriages (`OPEN_CARS`) go first. Everybody else is out of sight in a closed one.
- The town reports places about ten times a second, and people glide from one to the next a moment late. Whoever sits in something that moves by the time alone would shake in their seat, so `src/engine/carried.ts` tells the page which seat they have on a train, a bus or a cable car, and the page works out where that is. Something new that carries people belongs in there.
- People who move about on such a thing, or are on it only as part of an event, have a `footing` instead (`src/engine/footing.ts`): the lift at the Deep End, the record of the Grand Gramophone on its way up, a porter's cart, the beast's back, a stretcher and the kraken's arms. The page measures their place from the floor of it, so they never sink through it. Something new that moves with people on it needs a line in `footingAt`, which must be the same function that draws it, and its game sets `Player.footing`.
- Somebody who gets another order on board carries on from the next station. Nobody goes to bed on a train.
- Paths know the ride as a link with `rail: true`, whose cost stands for the time it takes, waiting included.
- Whoever has a medal to show lets trains go by until the cameras have been to them. Whoever is on a train when an event wants them comes down from the sky, as from the mountains.

## Nights

`src/engine/sim/night.ts` has the numbers: when people go to bed and get up, how many stay up, and who has no home.

- `abed` means in bed for the night. `asleep` is something else: a player who has said nothing for half an hour.
- A player's order waits in `resume` until the morning. A message in the last few minutes keeps their character up, and any message gets them out of bed. Whoever is sent to the magic creatures gets there and has their time with them before they go to bed.
- Players on their first day and a few residents have no home. They sleep in the guest house once the town has built it. Until then they sleep in the places of `world.camp`, by the campfire on the beach, and stay up when those are full.

## The town plan

`src/engine/sim/world.ts` puts the town together. Four files say what goes where:

- `streets.ts` has the streets. `CORNERS` are the points where they meet, and each street winds from one corner to the next through the points given for it. The roads, the traffic, the sound of footsteps and the street fights all read it. `onStreet` and `nearestStreet` answer where one is.
- `square.ts` has the town square in numbers: its outline, the monument and its fountain, the masts with lights, the town hall, the arcades and the market, and where the dojo and the library stand beside it. `places/square.ts` builds it from those numbers, and the tomato fight, the beast attack, hide and seek and most cameras take their measures from them too.
- `houses.ts` has one row for every house: the number of its front door, the model, where it stands and which way it faces. The path to the street makes itself. The guild houses on the northern half of the square are worked out in `square.ts` and follow its circle, with two front doors each and a home behind every door.
- `plots.ts` sets land aside for the places out of town, each built by its own file in `places/`. The stops of the express are in `src/engine/coach/roads.ts`, and the small towns in `country.ts`.

When you change any of it:

- A home is saved as the number of its front door, so a house can move or change its looks, but its row must keep its number. New doors come after the last. `world.test.ts` has the list, and checks that no two houses touch and that each faces a street or the square.
- Gardens, lamps and trees in the fields (`plantGreenery`) grow in whatever room is left, so they never have to be moved by hand.
- The square is a full circle without cars, 50 m from the monument to its edge (`RADIUS`). `SQUARE` is only the box round it, so ask `inSquare(x, z, margin)`. The town hall and the guild houses close it in the north, and the arcades (`src/models/world/arcades.ts`) in the south. Three wide ways lead out, to the east, the west and the sea (`WAYS`, `onWayOut`), and the streets run round the whole thing in a ring.
- To place something in the square, say how far round it is and how far from the monument: `around(angle, r)`, `facingIn` if it looks at the monument, or `over(degrees, r, y)`. Angles begin at the way to the sea.
- Keep 7 m either side of `x = 0` free from the monument to the sea for the beast. The tomato lorries come in by the ways in the east and the west, turn round inside and tip beside the fountain, so keep clear of `inTheWay` in `games/tomato/yard.ts`.
- The railway, the station, the coast road and the beach lie south of the square, with gardens between. The square was moved inland to give them room, so grow the town to the north, not towards the sea.
- People take the first free places in `world.spots.square`, so the list goes round the quarters of the square in twos and threes: that is what makes them meet and talk.
- The camera shots of each place are written out in `src/engine/camera/` (`rigs.ts`, `openings.ts`, `aerials.ts`), so move them along with the place.
- `besideTrain` in `rigs.ts` works out how far away the camera has to be for the whole train to fit, so use it for any shot of a train.
- Of two who belong together, neither stands in front of the other: two fighters, two people who talk, or somebody and the creature they tame. `src/engine/camera/apart.ts` says how much is hidden. `bestAngle` keeps to the side of a pair, `Beside` goes round two who move about, and if one is hidden for most of a second all the same, the camera cuts to another view. `scripts/measure-pairs.ts` measures it for every kind of shot.
- Nobody walks through the picture of a fight: whoever comes between the camera and the fighters fades out, in that picture only. `src/models/people/clearing.ts` has the sums, `clearing` in `director.ts` says for which shots. It works for street fights, mob battles and arena battles. In every other shot of somebody on foot, whoever stands closer than about 3 metres to the lens fades out in the same way.
- **Wide shots come by themselves** (`src/engine/camera/vistas.ts`): every plot in `plots.ts` that is at least about 17 m from its middle to its edge gets shots from all round it, from far above and on the way from its neighbours, and so does every island in `venues.ts`. They keep clear of whatever stands there now. A flight in `aerials.ts` is only needed for something that should be seen in one special way.
- **No camera bobs along with whoever it follows, and nobody at the front is cut off.** Matthew asked for both, in every event and between them. `src/engine/camera/steady.ts` has what a camera needs for that: `Dolly` keeps an even pace, `Level` ignores hops but follows falls, `Mover` is both for a point, `overHeads` lifts it out of a crowd, and `shortOfCliffs` keeps it from flying up over a rock. Never set a camera from somebody's own position every frame, and never build a lag of your own: a plain one drops behind whoever runs.
- Games in which everybody goes the same way use `camera/games/line.ts`: describe the way as a `Way`, and give `inLine` the place of the first. It then backs away in front of all of them, or comes after them from behind. `everybody` in the same file is the zoomed-out shot with the whole field in it, from the air; it gives back nothing where houses or trees are in between.
- During an event the main camera goes back to a picture of everybody after one or two shots of single people (`BETWEEN_WIDE` in `director.ts`), because Matthew misses those most.
- The `GameStatus` that a shot is made with is from the moment it began. Use `latest(g, s)` from `rigs.ts` for anything that changes during the shot, such as who is in front.
- `node --import tsx scripts/measure-cameras.ts bulls race between` plays events without a screen and says for each kind of shot how large people are, how often one of the first three is cut off, and how much the camera moves up and down, nods and pans. `--crowd=`, `--seed=` and `--shots` (each shot on its own line) are optional. Run it before and after a change to a camera.
- `frameAll` in `camera/framing.ts` turns and zooms a camera so that a list of points fits into the picture. Use it for shots of a whole field, with points that move evenly.
- Between events the main camera goes back to a wide shot after one or two people. The numbers are `WIDE_AFTER` and `WIDE_OVERDUE` in `camera/director.ts`. Contests have their own shots in `camera/contests.ts`.

## How an event ends on camera

Matthew's rule: the middle of an event belongs to everybody, and the end belongs to whoever can still win. Nothing may take the main camera away from somebody who is about to win, and it stays for a few seconds after they have.

- A game says when it is about to be decided, and by whom: `climax` on its `Game` (`game.ts`) gives back the `ids` of those who can still win, whoever is most likely to or in most danger first, and `within` how many seconds it may be over. The page hears of it at once. Keep it short, about the last 5 to 15 seconds.
- From then on `endingShot` in `camera/director.ts` only makes shots of those people. Falls, faces and everything else that happens goes to the small camera. Shots begun before that are left as soon as nobody in them can win.
- **Where there is a place where it is decided**, such as a finish line or a bell, film that place, with `climax` on the `GameCamera`. Nobody can say who will get there first, and the place is always right. **Where there is none**, leave it out: `everyone` in `rigs.ts` then puts all who are left in one picture, comes closer as they get fewer, goes round whatever hides them, and keeps whoever has just gone out in the picture for two seconds. `lowest` makes it look down from higher up, and `apart` is for games in which the last ones are never close to each other, such as hide and seek.
- Battles do the same with the last three, and contests with whoever leads in their last 12 seconds. Musical chairs, the beast, the cook-off, the skaters and the statues show their ends as an `opening` of their own instead. Such a shot must not begin before the winner has been seen winning for about two seconds.
- `node --import tsx scripts/measure-story.ts gauntlet race --seeds=6` plays rounds without a screen and says for each whether the winner was in the picture when they won, for how long before and after that, how large, and how many cuts there were in the last 4 seconds. `--shots` lists the last shots. Run it for every new event, and after every change to one. `camera/story.test.ts` checks six events.

## The picture runs 3 seconds behind the game

Matthew chose this, so that the camera is there before a fall, a blow or a win, and not just after. The price is that chat sees what its commands do 3 seconds later.

- The stream page gets everything from the town at once, and keeps it back: people, screen, sound, moments and ticker all wait in `Mirror` (`src/engine/mirror.ts`) and come out together. So nothing else has to know about it, and nothing may reach the screen past it.
- `DELAY` in `src/main.ts` is the number. Without touching the code: http://localhost:8080/?delay=5 makes it longer, and `?delay=0` switches it off. The town inside the page (`npm run dev`) answers at once unless it is asked for `&delay=3`.
- Each thing is shown by the town's own clock (`Timetable` in `mirror.ts`), not 3 seconds after it happens to arrive. So the picture rides out a pause of the town, or of the page, for as long as there is something left to show. After a pause the town lives through what it has missed in small steps, 3 seconds at most, and tells the page about each (`live` in `server/town.ts`). It also writes a line in its window about any pause of more than 0.7 seconds, with how much of it was its own work.
- What has arrived and isn't shown yet is `feed.ahead`, a `Scout` (`scout.ts`). Only the cameras look at it. It knows the next status with its spots, the next moments, and `deeds`: falls, blows and deaths of people in any event, told from how they look (`deedOf`), so a new event gets this for free as long as its people use the usual poses.
- The director works with and without it. Captions and titles never give away what is about to happen: they wait until it does.
- Viewers see the countdown later too, so events secretly take entries for longer (`EVENT_TIMING.forgives`). If the delay grows, that has to grow with it.

## Whom the cameras follow

Matthew's words: it "should be event based, the most exciting thing gets shown. If a player is active in chat it should show them more. When there's idle time, we show the active chatters instead of offline players."

- `chat` on a person is how much they have said lately (`src/engine/sim/chatter.ts`): every message counts, commands or not, each for half as much after 4 minutes, and no more than one every 5 seconds. `liveliness` makes a number from 0 to 1 of it.
- **In an event** the score of each story comes first, with more for what is about to happen to somebody in it (`DEED`), then whether they chat (`CHATTER`), and last how long ago they were seen. A very good story (`CANT_MISS`) even comes before the next wide shot.
- **Between events** chatters come first (`CHATTER_IDLE`). While one is around, what happens to residents and to players who have left counts for much less (`NOT_A_CHATTER`), and a fight between two residents goes to the small camera. News of the town itself, such as a ship or a finished building, still has its turn, and so do the wide shots.
- `scripts/measure-story.ts` counts both: `--delay=3` for the share of falls and blows that were in the picture from before they happened, and `--idle` for whom the main camera is on between events.

## Running

`!run` sends someone to the start in the stadium, and from there round the town, lap after lap. `src/engine/run/running.ts` decides how fast they are, when they trip, and what a lap pays.

- The track is one closed line in `src/engine/run/track.ts`, about 710 m long (`LAP`). Everything on or near it is given as metres from the start (`s`) and metres to the right of the middle (`u`). It is twice as wide in the stadium: `halfAt(s)` has the distance to its edge. Nothing may stand within `VERGE` of the middle. Streets and paths may cross it, but not where a hurdle stands.
- Practice makes people walk faster everywhere: `strideOf` turns the skill into a stride, up to six tenths longer, and `Sim.hasten` applies it. In the arena it gives a small edge to whoever flees or gives chase (`FLEET` in `battle.ts`).
- Where the track crosses the railway, `pack.ts` stops people in time. Nobody may ever fall or dawdle on the rails.
- While the town race is on, whoever trains steps onto the grass and cheers.

## Mining

`!mine` sends someone up to the mountain mine, where `src/engine/sim/mining.ts` decides what comes out of the rock and how often. The skill that each ore and gem takes, and what it pays, is in `src/shared/materials.ts`.

- `src/engine/sim/places/mine.ts` lays out the yard. Three people fit at every rock, each facing it.
- Whoever is mining at bedtime sleeps in the bunkhouse beside the mine, also without a home of their own.
- The gold rush lets people gather for longer than other events, because of the train ride. If the trip gets longer, raise `rushGathers` in `events.ts`.

## Woodcutting

`!chop` sends someone to the forest north of town. `src/engine/sim/woodland.ts` has the table of trees (`WOODS`), who goes to which tree, and when one falls and grows back. The skill that each kind takes and what a log pays are in `src/shared/materials.ts`.

- Everyone at an ordinary tree gets the logs they cut once it is down. The giant elder tree takes a crowd a while, so its logs count as they are cut.
- `src/engine/sim/places/forest.ts` lays out the trails and plants the trees, the common ones near the gate and the rare ones deep in. Trees that can be cut down are in `world.trees`, not in `world.placements`, because they come and go.
- A tree falls towards its `yaw`, away from the people at it. `src/engine/view/woodland.ts` draws that with `tilt`, which any model in the field can use, and `src/engine/camera/timberShots.ts` finds a spot to film it from.
- `status.felled` says which trees are down or about to be: `at` is when it topples, `CREAKS` before that it starts to creak, and `TOPPLES` after that it hits the ground.

## Trade packs

`!pack` sends someone to the trade post on the shore to tie up what they have gathered and carry it to a far-off land, where it sells for much more. `src/shared/packs.ts` has every pack (`GOODS`: what goes in, the level of Hauling it takes, what it is worth) and every land (`LANDS`: how far, how dangerous). `src/engine/sim/packs.ts` does the tying up, the selling and the prices, and `Sim.trade` sends people round.

- People pick for themselves: the pack and land that pay best for what they have. Of each kind they use what they have most of. With nothing to sell, they carry a sack of mail and are paid for the way.
- A pack is on `character.pack` from the moment it is tied up until it is sold. It is saved, and it stays with them through sleep and other commands: next time they are sent to `!pack`, they go on with it.
- Someone with a pack walks slower, less so with a high Hauling skill. Nobody can rob them on the coast road.
- A land pays less for a kind of pack when it gets too many of them, and more for the others. That wears off by half every 20 minutes and isn't saved.
- To add a pack: a row in `GOODS` and a model in `src/models/people/packs.ts`. To add a land by road: a row in `LANDS` and a place, as in `places/villages.ts`.
- For Farhaven overseas, a ship does the carrying, with `!sail`: see Ships and the sea. `best(c, true)`, `start` and `finish` work as on land, then `deliver` over there, or `lose` when the pack is robbed or goes down with the ship.

## Ships and the sea

`!sail` sends someone to sea and `!ship` to the shipyard. Nobody steers anything: whoever is in the harbour together is a crew, and a crew is the party that defends the ship.

- **A voyage** (`src/engine/sea/sea.ts`): people who have something to sell tie up a pack for overseas first, the others come along as guards. The first one aboard is the captain. The ship waits up to a minute or so for more, residents help out until there are eight, and then it crosses to Farhaven, sells, and comes home. Everybody is paid wages and gets experience, and practises Sailing.
- **Trouble**: three voyages in four meet pirates or, for a ship worth its while, the kraken. How strong they are follows from the number of people aboard and the packs, with a part that is always there. So somebody alone mostly loses, and a crew of eight or more mostly wins. The numbers are at the top of `sea.ts`, `pirates.ts` and `kraken.ts`: play a few hundred fights again after changing them.
- **What is lost**: pirates take the packs and leave the ship. The kraken takes the ship down with its packs, and everybody swims home. Nobody loses skills, gear or coins.
- **The shipyard** (`yard.ts`): everybody who works there lays logs on the same ship, their own ones or driftwood. When there are enough it is launched, named after whoever did the most, and joins the harbour. There are always places on the Old Tub, so nobody has to wait for a ship to be built. Ships are saved in `SavedTown`. Whoever is at sea when the town stops wakes up on land with their pack.
- **Where a ship is** follows from its last order and the time alone (`Motion` in `ships.ts`), and the same goes for the pirates' ship and the arms of the kraken. The town only sends orders, and the picture, the cameras and the sound work out the rest. A `Sailor` has a place on deck in the ship's own terms: x to its left, z towards the bow. `onShip` turns that into a place in the world.
- **Pirates** are drawn like everybody else, but they are no `Character`. They travel as `strangers` with ids from a million on, and appear in `feed.others`.
- **The arms and the camera**: shots of a kraken fight start from where the arms cover the least of the picture, whatever they do next (`armsBefore` in `camera/seaShots.ts`). If one still stays in front for half a second, the next shot begins (`ARMS_COVER` in `director.ts`).
- **Mobs** fight the kraken: whoever has one lets it out once, at one of its arms. They stay in their orbs when pirates come, because pirates are people. On board, `summon.charge` is in the ship's own terms, and the page keeps the mob on the deck.
- **Cameras**: a fight with players in it gets the main camera, from the first sight of the enemy to the end, unless an event is on. A fight among residents only now and then.
- To see one at once: `town.sim.sea.expects = 'pirates'` (or `'kraken'`, or `'nothing'`) on the console, and then `town.say('Dan', '!sail')`.

## New continents

`!explore` sends someone to the harbour as well, but this crew sails past the edge of the map. The world has no end: there is always another continent further out, and nobody knows it before a player has found it.

- **A trip** (`src/engine/explore/expedition.ts`): everybody who is in the harbour for it leaves on one ship, up to 48 of them. Residents fill a small crew up to six, but never go by themselves. Out at sea the crew sights land, drops anchor and swims ashore. Then they walk on in groups of about four, each to the nearest region where nobody has been, look at what is there, and go back. Next time a ship lands on another part of the coast.
- **Names**: whoever sights a continent gives it their name, and so does whoever is the first in a region (`names.ts`). A good explorer sees land sooner than others, and a player before a resident. Skill: Exploring.
- **The next continent** has to be looked for once the last one is known from coast to coast: two trips for the second, then three, then four (`tripsTo`). A trip without land in sight still charts a stretch of ocean, which gets a name too.
- **Everything about a continent follows from its number** (`continents.ts`): its place, coast, regions, trails, landings, mountains and landmarks. `growth.ts` does the same for what grows there. So the town only saves which regions are open and who opened them (`map` in the saved fleet), and tells the page no more than that. Changing the way they are made changes the continents that people already know, so don't touch that lightly once players have their names on them.
- **`groundHeight` knows about them**, but only beyond 1.5 km from the town, and only once somebody asked for that continent with `continentOf`.
- **The picture** (`src/engine/view/newLand.ts`): only one continent is ever drawn, the one that the ship is on its way to or was at last. It is made while the ship is out on the open sea, 3 ms in each frame. Mist lies over every region that isn't open yet, makes way for people who walk through it, and rolls back from the middle of a region once that has been reached. The sea's shader reads the coast from the same table as the land: `drawShore` in `view/water.ts` puts it there. The shape itself comes from `anyShape` in `sim/shores.ts`, another one for every continent.
- **Cameras**: land in sight over the stern, the crew swimming ashore, a flight up from every new region while the mist rolls back, and now and then a look at the newest continent. The first sight of new land comes before nearly everything on the main camera, a street fight included.
- To see it at once: `town.say('Dan', '!explore')` on the console and let the town run about five minutes. To start further on: `town.sim.sea.expeditions.restore({ lands: [{ id: 0, name: 'Bobland', by: 'Bob', regions: [{ site: 0, name: 'Bob’s Rest', by: 'Bob' }] }] })`.

## What the town builds

`!build` sends someone to the town's present project, where everybody's logs and stone go into one building. It rises piece by piece, and once it is finished it stays for good, with the names of its builders on a plaque.

- `src/engine/sim/projects.ts` has the list (`PLANS`), what each one is good for, what a piece pays and how much a project takes. That grows with the number of players in town, so ten and a thousand of them both need about an hour. After the last one comes the sky tower, one floor after another, without an end.
- Whoever has no logs or stone still helps, but at a quarter of the speed.
- A finished project waits until no event is on, so that the main camera can come to see it (`src/engine/camera/projectShots.ts`).
- `src/engine/sim/sites.ts` says where everything of a project stands and between which shares of the work each part rises. The world plan, the pictures and the cameras all read it. The land is kept free from the start, so nobody is ever in the way.
- `src/engine/view/projects.ts` draws it. `field.grow` shows any model as far as it has been built (`src/models/world/growing.ts`): walls rise, and windows and beams appear once the building is high enough.
- How far the town has got, and the plaques, are saved in `SavedTown`. Only the number of finished projects is kept, so add new ones after the last of `PLANS`. A town that is already on the sky tower would then take one of its floors for the new project, so think that through first.
- What they do: people without a home sleep in the guest house, fishers go over the footbridge to Gull Island for bigger fish, the watchtower wears down the beast, the library makes everybody learn faster, and after every project the whole town learns faster for a while.

## Whirligig Pier

The amusement park stands on a boardwalk over the sea, south of Barleywick. `!ride` sends someone there for one ride, mostly the Sea Serpent, a rollercoaster with a 24 m hill and a loop, and otherwise the Ferris wheel or the carousel. Afterwards players go back to what they were told to do before. Residents go there by themselves.

- The rides never wait for anybody. Where a train, a cabin or a horse is follows from the time alone (`serpentAt`, `seatAt` in `src/engine/fair/rides.ts`), like the trains and the buses, so every page can work it out by itself.
- The track is a list of pieces in `src/engine/fair/coaster.ts`, and the speed of a train follows from its height. `fair.test.ts` checks that the pieces join up, that trains never meet, and that ships stay well away from the track.
- `Fair` in `fair.ts` calls the first in line forward shortly before a seat comes round, puts them in it, and lets them off again. Whoever is on board can't be interrupted, except by an event that they have entered: then they are set down at the exit.
- People on a ride can be upside down. `Person.seat` in the feed says where they sit, and `seatAt` gives the seat's `tilt` and `tips` next to its heading. `turned()` in `rides.ts` works all three out from where the seat points.
- When a player is about to go over the top, the camera gets on board (`src/engine/camera/rideShots.ts`). Try it with `?crowd=60&hour=22` and `!ride`.

## Faiths and shrines

- There are three things to believe in: the Helix Fossil, the Rubber Duck and the Stinky Cheese. Names, chat words, prayers and colors are in `src/shared/faiths.ts`. The ids are saved with every character, so they never change.
- `!pray duck` (or `!worship`, `!duck`, `!helix`, `!fossil`, `!stinkycheese`) sends somebody to a shrine. Like a ride or a meal it is an errand: they pray for about half a minute and go back to what they were told before. `!cheese` alone stays the cheese roll.
- They follow a faith from the end of their first prayer on, not from the command. Only `!pray`, without a name, goes to the shrine of their own faith, or to the nearest one for those who have none. A prayer to another faith makes them change sides, and the count of their prayers starts over.
- A faith gives nothing yet but the ring round the level in the name tag. Each ring is one rule in `src/ui/styles.css` (`[data-faith='duck']`). `Character.prayers` is counted and saved, so that it can matter later.
- The shrines are plots like any other (`helixshrine`, `duckshrine`, `cheeseshrine`), built by `sim/places/shrines.ts` after the plan in `src/engine/faith/shrines.ts`. The models are in `src/models/world/shrines.ts`. Nothing that could hide an idol grows within `OPEN` metres of its plot.
- About two in three residents have a faith from the start. They go to pray now and then, and never change sides. Whoever lives in a small town stays there.
- To add a faith: an id at the end of `FAITH_IDS` with its entry, a plot at the end of `PLOTS` and `PLACES`, a path to it in `world.ts`, an idol and a court, its line in `SHRINES`, and a ring.

## The scrapyard

`!sneak` sends someone to the scrapyard, to tiptoe past a giant sleeping dog, take something from the heap behind it, and bring it out through the gate. That teaches Stealth and pays in coins, now and then with loot.

- `src/engine/sneak/yard.ts` plans the yard: four lanes from one hiding place to the next, two close by the dog and two along the fence. It works for a gate on any side of a plot.
- `src/engine/sneak/sneaking.ts` moves everybody past the gate, one step at a time. `sim.ts` only sends people there and calls them away. All the numbers are at the top, and what they were tuned for is beside them.
- The dog's mood is in the town's status for the pictures and the sound, with the place where somebody last trod on something.
- What Stealth does elsewhere: whoever has it may slip away from a row before it becomes a street fight (`SLIPS_AWAY` in `sim.ts`).
- Nothing here takes coins or items from other players. Keep it that way unless Matthew decides otherwise.

## Mobs and wild country

`!tame` sends someone out into wild country: into the woods, up into the mountains or out to the dunes on the mainland, or to Last Laugh Island when no battle is near. There is no place just for finding mobs: Matthew decided that they live in areas all over the mainland and the islands. People walk or take the train, and for Last Laugh Island they fly on a sky ray from the roost behind the forest. In a glade out there they creep up on a magic creature with a glowberry. That teaches Taming. Most creatures only want the berry, and the rangers pay for having seen them. Now and then one comes along: then it is a mob of theirs. Matthew decided that mobs are found out in wild landscapes and never in town, that each landscape has its own, and that they are magic creatures instead of farm animals. Mobs live in orbs and are let out for tasks and battles, because pets walking around would crowd the world. They never fight people, only beasts and other mobs.

- `src/shared/mobs.ts` has the landscapes and the twenty kinds: where each lives, its grade, the skill it takes, what it helps with, which country it lives in (`LIVES_IN`), and in `MOB_FIGHTERS` what it is like in a mob battle and the names of its two moves. A new kind also needs a rig and shape in `src/models/animals/magic.ts` or `magicBirds.ts`, a line in `ANIMALS` in `src/models/catalogue.ts` and in `SPECIES`, a call in `src/audio/town.ts`, and a way to say no in `SNUBS` in `src/engine/taming/taming.ts`. They are our own designs. Don't copy creatures from other games.
- `src/engine/wilds/land.ts` says what a glade is, and `sim/places/glades.ts` gives each a path round it and room to stand. Everything that makes homes must stay near the end of `makeWorld`, after the houses, or the numbers of the front doors change.
- **Homes find themselves.** `findHomes` in `sim/places/mobHomes.ts` looks for quiet, level spots in the right country, a short walk off the paths that are there, up to three for the creatures of each landscape. It draws the path there and plants what grows round it (`GROWS`). So when the land, the roads or the stations change, the homes move along, and nobody writes down where they are. `World.glades` has all of them, the ones on the islands too. The numbers are at the top, and `mobHomes.test.ts` checks the rules. The page and the town work it out by themselves and get the same answer.
- `landscapeAt` in `sim/landscapes.ts` says what kind of country a spot is, and `regionAt` what people call it. That is all that the creatures know about the map. **Whoever changes the land changes that file**, and gives new kinds of country to their creatures in `LIVES_IN`.
- Every landscape has homes on the mainland now: in the Great Forest, the mountains, the Snowfields, the Red Lands, the Marsh and the Dunes, three each.
- An island just for mobs, called the Wilds, was taken out again with its rope bridge: Matthew saw no purpose in it any more, and it looked unnatural. Don't build another one.
- `WILD_CORNERS` in `wilds/land.ts` are the two homes that were chosen by hand, because people work close by: one in the forest next to the town, and one in the mountains past the mine.
- `ISLE_GLADES` are five open places on Last Laugh Island (`sim/places/laughGlades.ts`). Nothing was built there and the land is as rough as ever, because the island belongs to the battle. Nobody sets out for it in the seven minutes before a battle there (`isleOpen` in `sim.ts`). When people gather for one, whoever is waiting in a glade moves on. When it begins, `clearIsland` puts the last ones back at the roost, and the creatures and the rays are gone until it is over.
- `src/engine/wilds/rays.ts` works out where the sky rays are from the time alone, like the trains: they fly between the roost and the frozen lake on Last Laugh Island. Any number of people fit on one: the first ones sit on the benches where everybody can see them, and the others are in the howdah. Nothing may stand in their way: the line is `TO_THE_LAKE`.
- `src/engine/taming/taming.ts` runs the creatures of every glade and everybody's turn. People prefer homes with kinds that they don't have yet and those that aren't far (`FAR`), would rather not fly overseas (`OVERSEAS`), never go further than `FURTHEST` while there is something nearer with room, and move on to another after seven to twelve minutes, because the ways between them are long (`span` in `sim.ts`). At most five are out in the middle of a glade at once. In a crowd creatures also come up to people at the edge. Legendary ones only visit, about every half hour for eight minutes, and that is in the news. The numbers are at the top.
- A wild creature is sent as where it is going and since when (`whereIs`), not as a position ten times a second.
- `src/engine/taming/summons.ts` lets mobs out. Nobody has to type anything. At work (`WORK`), whoever owns one that is good at it lets it out for about half a minute, every few minutes. Skills grow faster in that time (`lessonsWith`), but not levels.
- Against the giant beast and the kraken everybody lets their best mob out once, and it charges. Such a fight calls `summonToCharge` when it is time, `landsCharge` in every step, which says once how hard the blow is, and `callBack` for whoever is knocked out. Don't use them against people.
- **Mob battles** (`src/engine/brawl/mobBattle.ts`): when a row between two people who both own mobs comes to blows, they let the mobs settle it about three times in four, more for good tamers and less for good fighters (`MOB_BATTLES` in `sim.ts`). Both send out as many as the other can, up to three, with the best one last. The mobs take turns, and whoever runs out first has lost. A better grade and more Taming help, but any mob can beat any other between equal tamers. It is a `Brawl` with `mobs` set, so the ring of people, the cameras and the coins work as in a street fight. Nobody is knocked out, and the two like each other a little better afterwards, not less.
- What a mob does in a battle is an act with the time it lands (`Bout` in `summons.ts`), sent when it begins. Hits, dodges and faints are settled by then, so that every page shows them at the right moment.
- To see one at once, press "Mob battle" under the pretend chat.
- A mob out of its orb is not simulated and never comes to harm: one that faints in a mob battle is fine again when the next one starts. The town says who let it out, when, and at whom, in `Character.summon`. Each page draws the rest (`view/mobs.ts`), only near its cameras, and never more than 24 at work and 60 in battles.
- Everybody has one of a kind at most.
- Clips of all animals and people share a texture each, folded into columns (`src/models/kit/boneTexture.ts`), because graphics cards refuse one that is taller than 8192.

## The bridge to Arena Island

The Gladiator Bridge, in stone, leads from the headland south of the town to Arena Island, and people really cross it.

- **To move or stretch it**, change its two ends in `ENDS` (`src/engine/bridges/plan.ts`). The arch, the number of pieces, the land at both ends, the paths, the pictures, the boats' arch and the cameras follow. `TO_COLOSSEUM` is the way from the bridge to the avenue. Then run `src/engine/bridges/bridges.test.ts`: it checks that both ends are on level, dry land, that nothing stands on the deck, that people get across on foot, and that boats, ships, rays and the airship stay clear.
- The land is made level where a bridge comes down, and never sticks out through a deck: `banked`, the last step of `groundHeight`. Trees and rocks keep off (`bridgeAt`).
- Every piece is a model of its own (`gladiator_piece`), because no two are at the same height. Its variant is its number, counted from the mainland, so `pieces.ts` looks for a seed that gives it.
- By day some of those who hang around walk to a balcony on the stone bridge or to the gate of the Colosseum (`TO_BRIDGE` in `sim/sim.ts`).
- The ferry sails through an arch (`throughArch`). Ships with masts are too tall for that, so their lanes stay east of the bridge.

## Musical chairs

`!chairs` takes everybody by express to the Grand Gramophone on Gramophone Green, north of Barleywick: a record player 76 metres long, with a horn 43 metres high. It stands there all the time. People go up the piano steps and gather on the record, and dance round the chairs for as long as it plays. When it stops, the tone arm lifts off. Whoever has no chair drops through a trapdoor into the works, is blown out of the horn, and floats down under an umbrella to a seat in the stalls, where they watch the rest.

- `src/engine/games/chairs/venue.ts` has all the measurements of the building, for the rules, the cameras, the models (`src/models/world/gramophone.ts`) and the pictures. It also has the seats for those who are out (`STALLS`) and the way there (`wayTo`).
- `src/engine/view/games/gramophone.ts` moves the record, the arm, the horn and the crank, and fills the stands. The rows that the players will need stay empty.
- The floor is the label of the record. In a crowd it spreads out over the record, which is large enough for about 2,000 people. Above that it covers the edge as well.
- The arm swings along the right-hand side (`needle` in `stage.ts`), so cameras low down stay at the front or behind the needle.
- `src/engine/games/chairs/stage.ts` works out the stage: how many chairs each round has, where they all stand and where people walk. The rules, the cameras and the pictures use the same two numbers for it, so change it only there.
- `scramble.ts` is the part after the music stops: who reacts when, dashes, trips, shoving matches and people who sit on a lap. All the odds are at the top. `chairs.ts` does the rest of the game.
- The moment that the music stops is `facts().stopsAt`, known from the first second of the music, so that the sound can stop exactly then. Nothing on screen may give it away.
- Running helps people react and get there first, and Toughness helps them keep their feet and win a shove. Luck only adds a little. Losing costs nothing.

## Chat

The page address picks where chat comes from:

| Address ends in | Chat |
| --- | --- |
| nothing | Pretend chat with just you, typed into the box on screen |
| `?crowd=200` | Pretend chat with 200 made-up viewers |
| `?channel=name` | Real Twitch chat from that channel. It is read as a guest, so it needs no account and can't post. |

Alternative spellings such as `!dojo` for `!train` are in `src/chat/parse.ts`. Twitch supports guest reading in practice but doesn't document it, so `TwitchChat` also accepts a login and token as a fallback.

## The admin page

A page for testing that works on the running town: http://localhost:8787/admin.html on the town's own computer. Only that computer can open it: Matthew decided against reaching it from elsewhere (2026-12-29). To try things away from the stream, use the "Admin" button of `npm run dev`, or start a second town with `PORT=18080 WEBSITE_PORT=18787 npm run town` and no channel.

- **Orders** are the `AdminOrder` type in `src/shared/admin.ts`. `Admin` in `src/engine/admin/admin.ts` checks and carries out each one, wherever it came from, and `AdminState` is all that the page shows. A new event, command, item, skill or place shows up by itself.
- **Test players** are characters with a user id that starts with `test:` (`isTester`). They play like anybody else, but are never saved, never on the player website, and don't add to the town's projects, ships or the forge's shelf. Nobody can take coins from them in a fight. Check `isTester` in anything new that lasts beyond a restart. They still count as rivals in events, so prizes go to real players as usual.
- **Skipping a countdown** makes the town live 20 times as fast until 6 seconds before the start, so trains and airships are where they belong. Ending an event is fair to those in it: a contest pays by its standings, a game gives everybody the prize for taking part, and in the arena people drop out until there is a winner.
- **A restart** brings back the usual speed, calendar and events. Only what real players were given stays.

## People up close

Heads, hands and people's own clothes are detailed models that take minutes to work out, so that is done beforehand. `src/models/fine/` has the code that makes them and the finished files (`baked/`). Everything else that people wear or hold is made while the game loads, from the simple shapes in `src/models/people/`, with a surface on top (`fine/cloth.ts` says what each thing is made of).

- **Work them out again** after a change in `fine/heads.ts` or `fine/person.ts`: `node --import tsx src/models/fine/bake.ts quiff` for one head, `body --redo=tee` for one piece of clothing, `--draft` for a quick look, no name for everything (some minutes). Commit the files in `baked/` with the change.
- **Shoulders**: a top that is carved with a round shoulder takes its bones from `trunk` in `fine/person.ts`. It lets the cloth go along with the arm a little; without it the shoulder stays behind as a lump when the arm goes up. Look at a new top with `clip: 'cheer', u: 0`, on a round and on a slim body.
- **Look at them**: `npm run dev`, open `/models.html`, and type for example `sheet.people(sheet.heads.map(head => ({ head, gear: { hat: 'top-hat' } })), { at: 1.5, size: 0.5 })` in the console.
- **A new head** is a row in `FACES` in `fine/heads.ts` (a list of numbers: the masses of the head, eyes, brows, mouth, hair), its name in `HEADS` in `people/looks.ts`, and its words in `website/page/words.ts`. Players then find it under Looks. Never take a head out or rename it without telling `headLike` in `looks.ts` who gets which instead, because characters are saved with it.
- **Bodies**: everybody has the same skeleton, clothes and animations. `people/looks.ts` has the heights, builds and shapes as lists of multiples of an ordinary body, `people/physique.ts` multiplies the three and keeps two extremes together from going too far (`soft`), and the shader reshapes body and clothes alike (`PHYSIQUE` and `GROWN` in `kit/material.ts`). So a new item or a new animation fits every body by itself. A new height, build or shape is a row in `looks.ts` and, where its id doesn't say it, a name in `website/page/words.ts`. Never take one out, because characters are saved with it.
- **Animations and bodies**: a clip that sits, lies, hangs, swims or works at something says so with `keeps` in `people/clips.ts`, and then short people aren't inside the bench and tall ones don't float over it. At a worktop short people get a box to stand on. `strides` is for clips whose feet go with the ground. Something large that hangs in front of the chest goes in `LOADS` in `people/crowd.ts`, or a big belly bends it.
- **Look at a new item or clip on all kinds of bodies**: `sheet.people([['tiny', 'enormous', 'pot-belly'], ['giant', 'skinny', 'all-legs'], ['average', 'sturdy', 'gorilla']].map(([height, build, body]) => ({ look: { height, build, body }, clip: 'sit', gear: { top: 'hoodie' } })), { at: 1.1, size: 1.4 })`.
- Whatever floats over people or films them asks `tallerOf` on the stage how much higher than usual the top of a head is. The cameras get it with `lift`.
- **A new hat** is modelled on one plain skull and fits every head: `people/fit.ts` says how each hat sits (`SITS`) and works out how it is resized for a head, from sizes that were measured when the head was made. The same file picks one of four cuts of hair, so that none pokes through. Look at a new hat on all heads, from the front and from behind.
- Something that goes round the waist or the shins, over the plain shirt or trousers, belongs in `WAISTS` or `SHINS` in `people/crowd.ts`.
- People have four levels of detail, by distance: 0 for the few that fill the picture, then 1, 2 and 3. What costs time is the number of different shapes on screen, not the triangles, so everybody with the same head or shirt is drawn at once.
- Animations close the eyes and move brows and mouths through three bones. Every head has them somewhere else, so the shader moves each around a point of its own (`Motion.own`, `eye` and `lid` in `kit/sculpt.ts`).

## Buildings, trees and things up close

The models in `src/models/world/` are written with plain boxes, tubes and lumps. `world/structure.ts` turns them into something better by itself from close by and from the street; from far away they stay plain.

- **What something is made of** follows from its colour: browns are wood, greys are stone, the game's brick, bark and leaf colours are what they say. The three colours that every copy picks for itself (walls, roof, trim) get theirs from `made` in `world/registry.ts` (`HOUSE`, `TREE`). When a model gets the wrong surface, say so there (`brown`, `grey` and `sand` say what those colours are for this model), or wrap the piece in `s.of(TILE.wood, () => ...)`.
- **Leaves**: a `blob` in a leaf colour, and every `blob` on a tree, gets real leaves all over it. Bigger models get bigger ones, and leaves inside another lump are left out. `boughs` in `nature.ts` does the same for needles.
- **Houses**: use `walls`, `gableRoof`, `hipRoof`, `window`, `door` and `chimney` from `parts.ts`. They bring the footing stones, single roof tiles, curtains and bricks.
- Something that has to light up together with a window goes into `s.behindGlass`. Every window has a number, which has to be the same at every distance.
- Look at a model with `sheet.world(['house_1', 'tree_oak'])` in the console of `/models.html`. Keep one under about 100,000 triangles from close by and 20,000 from the street.

Every kind of thing in view costs a draw call, and a second one for its shadow. So `WorldField` leaves out shadows that would fall outside the sun's reach, and things that the haze has swallowed (`View` in `src/models/kit/batch.ts`). Anything new that is drawn in its own way should do the same.

### Trees far away

Trees and bushes show their real leaves at any distance. `src/models/world/cards.ts` has all of it.

- **Up close** they have their full shape, then the simpler one for the street, and from about 90 m (a big tree) they are **cards**: one flat square each, always facing the camera, with a picture of the simpler shape on it. All tall trees in view are one drawing call of two triangles a tree, and all bushes and hedges another.
- **The pictures** are taken when the page opens (`Field.photograph`, while the ground is being made): every shape from 12 sides and 3 heights, once more without leaves for those that lose them. A card blends the four that were taken closest to where the camera is. They hold colour and which way things face, not light, so day, night, seasons, snow and wind work as on the real shape. They take about 290 MB on the graphics card. `PIXELS` is the number to lower if that is too much.
- **Nothing jumps**: around both changes (`FADE`) a tree is drawn twice for a while, and one melts into the other dot by dot. The formulas for it exist twice, in `FADE` for the processor and in `FADE_GLSL` for the shader: change both together.
- **To give a new plant a card**, add it to `TALL` or `SMALL`. It must fit into the size that the catalogue gives it and can't glow. Everything else still has a third, plain shape for the distance.
- Whatever leans, lies on the ground or is half built is never a card.

### Animals

Animals are made with `Pelt` (`src/models/animals/pelt.ts`), which knows everything that `Sculpt` does. Whatever takes its colour from the coat gets fur by itself, or feathers when `SPECIES` says so.

- **`melt`** joins balls and tubes into one skin. Legs go in `limbPart`, so that they don't stick to each other. `patch` only adds colour: spots, stripes, socks. Bare skin inside goes in `s.of(TILE.skin, ...)`.
- **`fuzz`**, the list after that, grows real tufts or feathers. `where` says where and how long, `way` which way they lie. Keep it away from the eyes with the last argument.
- Melted shapes are bigger than their parts, so put eyes and noses a little further out. One animal takes about half a second to make, so choose `cell` no finer than you need, and stay under about 25,000 triangles from close by.
- Look at one with `sheet.animals([['cat', 'walk', 0.2, 0]])` or `sheet.guardDogs([['awake', 0.2]])` in the console of `/models.html`.

### Ships, the kraken and the beast

- Ships are made with `Shipwright` (`src/models/ships/wright.ts`): what is made inside `along` has its grain from bow to stern. All six come from one drawing in `ship.ts`, with the sizes in `hulls.ts`, which the crews walk by. So change how a ship looks, but not where its decks are.
- A ship is two shapes: the ship, and all its sails together. Single sails are only drawn while they are being set or furled. Ships of a kind share their shapes.
- The kraken is a `Pelt` with bare skin. Its arms (`createTentacle`) are bent anew in every frame.
- So is the giant beast (`src/models/beast/shape.ts`), with the island on its back made by a `Structure` that has bones. People stand on it (`BACK` and `FALLEN_HEAD` in `src/engine/games/beast/moves.ts`), and a test checks that their feet still touch it. Look at it with `sheet.beasts([['roar', 0.5]])`.
- Look at them with `sheet.ships(['galleon', 'brig 2', 'kraken', 'arm'], { sails: 1 })` in the console of `/models.html`.

### Water

`src/engine/view/water.ts` draws all of the sea, the pools on the islands (the sea shows through their bottom) and the basins of the fountains.

- The swell is in the shape of the surface, and `wave` has to stay as low as it is, because boats and swimmers go by `SEA_LEVEL`. Ripples, foam and the net of light on the sand all come from one small picture that repeats (`seaPicture`).
- Whatever floats or stands in the sea calls `afloat.add` in every frame, with its size at the waterline and its speed. The sea then draws foam round it, and a wake behind it. The nearest `MOST_AFLOAT` get it.
- The sand shows through near a beach, so the sea is drawn after everything solid. Anything else that can be seen through comes later, so leave `renderOrder` at 0 or above.
- The sea has no end: it is one sheet of rings that follows each camera (`seaSheet`), fine near it and coarse at the horizon.
- The mainland's coast comes to the shader as a small picture made from `sim/coast.ts`. The outlines of the islands are repeated in the shader, so if one of those changes, change `offIsland` too. The river in So Long Canyon has a line of its own there, which repeats `bendAt`.
- Texture reads are what the shader costs. What is only needed near a beach or in foam is read inside an `if`, with `textureGrad`.

### Props that move by themselves

- `solo` (`src/models/solo.ts`) makes one model into an object of its own, with surfaces chosen by colour. It is for things that a `Field` can't turn.
- For ordinary Three.js meshes, such as an `InstancedMesh` with the mallets of the gauntlet, make the shape with `propShape` and the material with `propMaterial` (`src/models/fine/props.ts`). Everything of one game shares one material.
- `{ other: TILE.canvas }` gives a surface to whatever has none of its own. An instanced shape is drawn in full for every copy, near or far, so keep it light: `props.test.ts` watches the gauntlet.

### The ground

All ground is drawn by one shader in `src/engine/view/terrain.ts` (`SURFACES`), so its details cost no drawing calls.

- **Paving, roads, paths and floors**: a new colour in `Paint` also goes into `MADE_OF`, which says what it is made of (slabs, setts, asphalt, soil, wood, sand...). A colour that isn't listed looks like plain stone.
- **Land**: colours, and the way the ground faces, belong to the corners of the triangles (`soft`), so grass, sand and rock run into each other. `stony` says where rock comes through, where crops grow and where there is pasture. `crag`, `strata` and `ash` are rock in the colours of the land itself, as on Last Laugh Island. Ground without a `made` is grass where `lie` says so and rippled sand everywhere else.
- The surfaces themselves are layers in `src/models/fine/tiles.ts`. A layer that only the town needs goes into `WORLD_ONLY`, so that the player website doesn't have to make it.

### What the cameras keep out of

A camera looks for a place from which nothing large stands between it and whoever it films. It can only do that with things it knows, so anything new has to be on one of these lists:

- **Large models**: `src/models/solids.ts` holds the boxes of every large model. Run `npx tsx scripts/solids.ts` after adding or changing one (45 seconds, and a test says so when one is missing). `src/models/seeThrough.ts` names the thin ones that hide nobody, and the few whose walls are written down somewhere else.
- **Placed by a view** instead of by the world, such as the Deep End: put the placements in a list that `makeWorld` can read too, such as `src/engine/skate/pieces.ts`.
- **Hills** are looked at by themselves (`overLand` in `camera/rigs.ts`).
- **Anything that drives** goes in `camera/passing.ts`: where it is now and in the next seconds. While a shot is chosen, a train that will pull in within nine seconds (`LOOKS_AHEAD`) already counts as being there. A fight by the rails picks a side without rails in front, and looks down from above when there is none.
- If something covers the view all the same for more than `COVERED_FOR` seconds, the director cuts away.

There are about 24,000 boxes in the world, so go through `nearbyOf(blockers)` and not through the whole list.

## Ground rules

- TypeScript in strict mode, npm, Vite, Vitest, three.js 0.188. One `package.json` for the whole repository.
- Tests sit beside the code as `something.test.ts`.
- `src/engine/sim/`, `src/engine/arena/`, `src/shared/`, `src/chat/`, `src/shared/items.ts` and `src/models/catalogue.ts` must run without a browser and without three.js. The town has to keep living while the stream screen reloads, so for the real stream it runs in Node, with the stream page and the website connecting to it. For demos the same code runs inside the page.
- Units are metres and seconds. +x is east, +z is south towards the sea, +y is up. Models face +z.
- Game time (`sim.time`) drives everything in the town; it can run faster than real time in tests.
- Viewer names and chat text come from strangers: put them on a page with `textContent`, never `innerHTML`.

## How it fits together

```
chat ──ChatInput[]──▶ sim ──characters, moments──▶ director ──cameras──▶ world view (uses models)
                       │                               │──Scene──▶ sound
                       ├──GameEvent──▶ ticker, diaries └──StreamState──▶ stream screen
                       └──TownApi──▶ website
```
