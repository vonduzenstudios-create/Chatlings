# Better models, for comparison only

Nothing in here is part of the game. It shows one outfit with twelve heads, one house and a bit of the square at higher quality next to today's.

- See it: `npx vite --config vite.compare.config.ts`, then open `/compare.html`. Build it: `npx vite build --config vite.compare.config.ts`.
- Change a model in `heads.ts` (three styles of caricature, the same four faces in each), `person.ts` (the body) or `town.ts` (everything else), then work it out again: `node --import tsx src/compare/bake.ts house` (or `head_bold_bun`, or `body --redo=sweater`, or no name for all). That writes the files in `baked/`.
- `material.ts` and `tiles.ts` hold the surfaces, `town-side.ts` the two towns and the better light, `main.ts` the page and the timing.
- A face is a list of numbers in `heads.ts`: the masses of the head, where the eyes, brows and mouth go, and a hair style. Add `--draft` to see a change quickly.
