# Player website

Where a player sees their own character: what they are doing, their clothes, skills, diary and personality. Commands stay in chat; the only thing this page can change is what the character wears.

```
npm run dev:website          # http://localhost:5174, with a small real town and pretend players
npm run build:website        # the page for the real site, into website/dist/site
npm run build:website-demo   # one HTML file that needs no server, website/dist/demo/index.html
```

| Folder | What is in it |
| --- | --- |
| `page/` | The page (Preact). `words.ts` holds the wording, `scene/` the 3D character |
| `server/` | Twitch sign-in, the player's data, live updates |
| `shared/` | What server and page both use, and the demo town |

## Running it with the town

The town program always starts the website:

```
npm run build && npm run build:website
npm run town
```

Without `SITE_URL` it is at http://localhost:8787 and only this computer can open it. No Twitch sign-in is needed there: typing a chat name opens that player's character.

To let players in, set these in the environment:

| Name | Value |
| --- | --- |
| `SITE_URL` | Where players reach it, such as `https://play.example.com`. Turns on Twitch sign-in |
| `SESSION_SECRET` | At least 32 random characters. Changing it signs everyone out |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | From an application registered at https://dev.twitch.tv/console, with `SITE_URL` + `/auth/callback` as its OAuth redirect URL |
| `TWITCH_CHANNEL` | Optional: the channel's name, to link to it |
| `WEBSITE_PORT` | Optional, 8787 by default |

Sign-in asks Twitch for no permissions. The site keeps the player's Twitch id and name in a signed cookie for 30 days, and stores nothing itself.

## Beside the game

`page/beside.tsx` opens the same page as a panel in the stream page, when the town lives in that page (`npm run dev` and the playable link). The panel is narrow while the window is wide, so `styles.css` sizes things by the `.page` element: use `cqw` and `@container`, not `vw` and `@media (max-width)`.

## Good to know

- Characters are found by Twitch user id, the same id the chat work puts in `ChatInput.userId`.
- The 3D character and item pictures come from `src/models/figure.ts`.
- The slots shown are those with at least one item in `src/shared/items.ts`, so new kinds of gear appear by themselves.
- `words.ts` describes what each temperament does, so keep it in step with `choose` and `meet` in the simulation.
