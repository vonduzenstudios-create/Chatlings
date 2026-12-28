# Twitch Plays Life (working title)

An idle life sim that a whole Twitch chat plays together. Viewers type `!birth`, then give their character things to do (`!fish`, `!train`, `!work`…). Nobody steers a character directly. A directed camera tells the town's story on stream.

```
npm install
npm run dev        # the stream screen with a small town living in the page, for trying things
npm test
npm run typecheck
npm start          # the whole thing: asks for a Twitch channel, starts the town, opens the stream page and the player website
```

On Windows, double-click `Start the town.cmd` instead of typing `npm start`. It needs [Node.js](https://nodejs.org/en/download).

With `npm run dev`, the chat box has a "My character" button. It opens the player's page beside the game, for whoever the box is typing as.

On the stream page, press **L** to move and resize the panels by dragging. "Copy layout" gives the text to paste into `src/ui/layout.ts`, which sets the positions for everyone.

## Who works where

Each job stays in its own folder, so work can go on side by side.

| Folder | Job | Hands over |
| --- | --- | --- |
| `src/shared/` | The definitions everybody uses. Small and stable: ask the engine work before changing one. | types, item list, command list |
| `src/engine/` | The town simulation, its schedule, the world view and the camera director | `StreamSource`, `TownApi` |
| `src/engine/arena/` | The arena battle: the island's plan, the fighting, the storm. No three.js. Its pictures are in `view/arena.ts` and its shots in `camera/arenaShots.ts` | `Arena` |
| `src/chat/` | Twitch and pretend chat, spellings, cooldowns, flood control | `ChatSource` |
| `src/ui/` | The stream screen: camera frames, events list, name tags, ticker | `createStreamUi(root, source): StreamUi` |
| `src/models/` | Buildings, props, vehicles, people, animation, and the size list in `catalogue.ts` | `createModels(): Promise<Models>` |
| `website/` | The player's character page and its small server | |
| `server/` | The town program: keeps the simulation running, feeds the stream page, starts the website | `Town` |
| `docs/reference/` | Code behind the approved mockups, to borrow looks and colours from | |

Two files are shared but belong to one job: the models work owns `src/shared/items.ts` (an item is added together with its model) and `src/models/catalogue.ts`.

## Chat

The page address picks where chat comes from:

| Address ends in | Chat |
| --- | --- |
| nothing | Pretend chat with just you, typed into the box on screen |
| `?crowd=200` | Pretend chat with 200 made-up viewers |
| `?channel=name` | Real Twitch chat from that channel. It is read as a guest, so it needs no account and can't post. |

Alternative spellings such as `!dojo` for `!train` are in `src/chat/parse.ts`. Twitch supports guest reading in practice but doesn't document it, so `TwitchChat` also accepts a login and token as a fallback.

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
                       │                               │
                       ├──GameEvent──▶ ticker, diaries └──StreamState──▶ stream screen
                       └──TownApi──▶ website
```
