# Better models, for comparison only

Nothing in here is part of the game. It shows eight heads with all of the game's hats, one outfit, one house and a bit of the square at higher quality next to today's.

- See it: `npx vite --config vite.compare.config.ts`, then open `/compare.html`. Build it: `npx vite build --config vite.compare.config.ts`.
- Change a model in `heads.ts`, `person.ts` (the body) or `town.ts` (everything else), then work it out again: `node --import tsx src/compare/bake.ts house` (or `head_bun`, or `body --redo=sweater`, or no name for all). That writes the files in `baked/`.
- `material.ts` and `tiles.ts` hold the surfaces, `town-side.ts` the two towns and the better light, `main.ts` the page and the timing.
- A face is a list of numbers in `heads.ts`: the masses of the head, where the eyes, brows and mouth go, and a hair style. Add `--draft` to see a change quickly. A new head also needs a line in `HEADS` in `town-side.ts`.
- Hats are the game's own (`hats.ts` calls `HATS` from `src/models`), made once and resized for each head by `seat()` in `heads.ts`. The sizes are measured when a head is worked out and saved in `baked/fit_<head>.json`. Hair is saved in four cuts (`CUTS`): as it is, under a hat, under a band, and low under a skull. After changing a head or a hat, look at the row of heads from the front and from behind with each hat.
