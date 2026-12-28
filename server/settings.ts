import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Reads this computer's own settings from town.env in the main folder, if there is one. It is never committed. */
const file = fileURLToPath(new URL('../town.env', import.meta.url));
if (existsSync(file)) process.loadEnvFile(file);
