import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { SUPABASE_URL } from '../website/shared/online';

/** What "Connect the website.cmd" runs: asks for the secret key, tries it, and keeps it in town.env on this computer. */
const file = fileURLToPath(new URL('../town.env', import.meta.url));
const NAME = 'SUPABASE_SECRET_KEY';

console.log('\nPaste the secret key from Supabase and press Enter. It starts with sb_secret_ and stays hidden while you paste.');
// Nothing typed here is shown, in case the screen is being recorded.
const unseen = new Writable({ write: (_chunk, _encoding, done) => done() });
const ask = createInterface({ input: process.stdin, output: unseen, terminal: process.stdin.isTTY });
const key = (await ask.question('')).trim();
ask.close();

console.log(await connect());

async function connect(): Promise<string> {
  if (!/^sb_secret_[\w-]+$/.test(key)) return 'That is not a secret key, so nothing was saved. Copy the one that starts with sb_secret_ and try again.';
  const response = await fetch(`${SUPABASE_URL}/rest/v1/`, { headers: { apikey: key }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!response) return 'Could not reach Supabase, so nothing was saved. Check the internet connection and try again.';
  if (!response.ok) return `Supabase did not accept that key (${response.status}), so nothing was saved. Copy it again and retry.`;
  const others = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).filter((line) => line && !line.startsWith(`${NAME}=`)) : [];
  writeFileSync(file, [...others, `${NAME}=${key}`, ''].join('\n'), { mode: 0o600 });
  return 'It works, and the key is saved on this computer. The town uses it from its next start.';
}
