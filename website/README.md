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

## Running it for real

The program that runs the town also starts the website, and hands it the `TownApi`:

```ts
import { startWebsite } from './website/server';
startWebsite(engine.town);
```

It reads these settings from the environment:

| Name | Value |
| --- | --- |
| `SITE_URL` | Where players reach it, such as `https://play.example.com` |
| `SESSION_SECRET` | At least 32 random characters. Changing it signs everyone out |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | From an application registered at https://dev.twitch.tv/console, with `SITE_URL` + `/auth/callback` as its OAuth redirect URL |
| `TWITCH_CHANNEL` | Optional: the channel's name, to link to it |
| `WEBSITE_PORT` | Optional, 8787 by default |

Sign-in asks Twitch for no permissions. The site keeps the player's Twitch id and name in a signed cookie for 30 days, and stores nothing itself.

## Good to know

- Characters are found by Twitch user id, the same id the chat work puts in `ChatInput.userId`.
- `page/scene/models.ts` is a stand-in. Swap it for the real models by keeping `createFigure` and `createItem`.
- The slots shown are those with at least one item in `src/shared/items.ts`, so new kinds of gear appear by themselves.
- `words.ts` repeats two facts from the simulation: which activity teaches which skill, and what each temperament does. Keep them in step.
