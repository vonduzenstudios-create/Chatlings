# Player website

Where players see their characters: what they are doing, their clothes, skills, diary and personality. Commands stay in chat; the only things this page can change are what the character wears and how they look. Everybody can look at everybody's character, by name; only its own player can change it. Every look is free and open to everyone; `src/models/people/looks.ts` lists them.

```
npm run dev:website          # http://localhost:5174, with a small real town and pretend players
npm run build:website-online # the public site for GitHub Pages, into website/dist/online
npm run build:website        # the page for the town's own computer, into website/dist/site
npm run build:website-demo   # one HTML file that needs no server, website/dist/demo/index.html
```

| Folder | What is in it |
| --- | --- |
| `page/` | The page (Preact). `words.ts` holds the wording, `scene/` the 3D character |
| `server/` | `townLink.ts` connects the town to the public site. The rest is the small site for the town's own computer |
| `shared/` | What server and page both use, the public addresses in `online.ts`, and the demo town |
| `../supabase/migrations/` | The database: tables, and who may read and change what |

## The public site: https://vonduzenstudios-create.github.io/Chatlings/

```
player's browser ── GitHub Pages (the page itself)
        │
        └── Supabase ◀── town program, every 3 to 10 seconds
```

The page and the town never talk to each other directly, so nobody connects to the computer that runs the town, and the page keeps working while the town is closed.

- **Looking** takes only a name: the page calls `look_up`. `https://…/Chatlings/#Name` is a link to someone's character. To make characters private, add a migration that has `private.anyone_may_look()` return false, and change the line under the name field in `Welcome.tsx`. Players then still open their own.
- **Changing** takes proof, without a sign-in at Twitch and the email address that asks for. The page shows a code (`ask_page`), the player types `!sheet 482913` in the channel's chat, and the town hands it on with the Twitch id of who typed it (`town_pages`). The code is for one character, so it does nothing when anybody else types it. It only opens the page that asked for it, because that page also got a secret key, which it sends along as the header `x-page-key`. The database keeps only a fingerprint of that key, and checks it for every change.
- **What a code can't prevent:** someone may talk a player into typing a code from *their* page. The page warns about that, and "Sign out on every device" undoes it.
- **The town** calls `town_sync`: it hands over characters and gets back who is watching and which changes were asked for. Someone who has the page open gets news every 3 seconds, everybody else every 5 minutes.
- **The page** calls `my_character` or `look_up` every 5 seconds while it is visible, and `wear` or `restyle` to change clothes or looks. The town has the last word on both.
- **Restarts:** pages keep showing the characters while the town is off. When it starts again, `town_load` drops the pages of characters that were never saved. Saving itself is in `server/saves.ts`.
- **Publishing:** `.github/workflows/player-website.yml` publishes every change on the main branch.

Set up once:

1. A Supabase project, with every file in `supabase/migrations/` applied in order.
2. Its address and publishable key in `shared/online.ts`. Both are public.
3. The secret key on the town's computer: "Connect the website.cmd", or `npm run connect:website`. It is kept in `town.env`, which git ignores.

The town only connects when it reads a real Twitch channel, since nobody could show that they are a made-up viewer.

## On the town's own computer

The town program also serves the page at http://localhost:8787, for that computer only. There, typing a chat name opens that player's character. `WEBSITE_PORT` changes the port. It needs `npm run build:website` first, which `npm start` does.

## The admin page

`page/admin.html` runs the town for testing; the README of the repository says what it can do. There are three ways from the page to a town (`Desk` in `page/admin/desk.ts`):

- **On the town's own computer** (`/api/admin`): for that computer only. Orders have to come from the page itself, so other websites that are open there can't send any.
- **From anywhere:** the page signs in at Twitch through Supabase and calls `admin_look` and `admin_order`. Both answer only the owner of the Twitch channel. Twitch tells the town who that is (`room-id`), and the town tells the database with `town_admin`, so there is no list to keep and no password. The page itself is public, but does nothing for anybody else.
- **Beside the game:** `page/admin/beside.tsx`, for a town that lives in the stream page.

The town asks the database for orders every 10 seconds, and every 1.5 seconds while the page is open. Orders nobody picked up within half a minute are dropped.

## Beside the game

`page/beside.tsx` opens the same page as a panel in the stream page, when the town lives in that page (`npm run dev` and the playable link). The panel is narrow while the window is wide, so `styles.css` sizes things by the `.page` element: use `cqw` and `@container`, not `vw` and `@media (max-width)`.

## Good to know

- Characters are found by Twitch user id, the same id the chat work puts in `ChatInput.userId`.
- The 3D character and item pictures come from `src/models/figure.ts`.
- The slots shown are those with at least one item in `src/shared/items.ts`, so new kinds of gear appear by themselves.
- `words.ts` describes what each temperament does, so keep it in step with `choose` and `meet` in the simulation.
