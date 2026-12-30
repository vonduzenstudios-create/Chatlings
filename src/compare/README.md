# Better models, for comparison only

Nothing in here is part of the game. It shows one character, one house and a bit of the square at higher quality next to today's.

- See it: `npx vite --config vite.compare.config.ts`, then open `/compare.html`. Build it: `npx vite build --config vite.compare.config.ts`.
- Change a model in `person.ts` (the character) or `town.ts` (everything else), then work it out again: `node --import tsx src/compare/bake.ts house` (or `person --redo=hair`, or no name for all). That writes the files in `baked/`.
- `material.ts` and `tiles.ts` hold the surfaces, `town-side.ts` the two towns and the better light, `main.ts` the page and the timing.
