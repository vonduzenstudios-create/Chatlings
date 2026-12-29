import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

/** The parts of Supabase that the migrations lean on. */
const SUPABASE = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.identities (user_id uuid, provider text, provider_id text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
`;

export const uuid = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;

/** A real Postgres with every migration applied, for tests. */
export async function testDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE);
  const migrations = new URL('./migrations/', import.meta.url);
  for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(new URL(file, migrations), 'utf8'));
  return db;
}

/** Runs one query the way Supabase does for a request: as a role, and as a signed-in person or with the headers of a page. */
export async function ask<T = any>(db: PGlite, role: string, who: number | Record<string, string>, sql: string, values: unknown[] = []): Promise<T> {
  return db.transaction(async (tx) => {
    const [person, headers] = typeof who === 'number' ? [who, {}] : [0, who];
    await tx.query("select set_config('test.uid', $1, true), set_config('request.headers', $2, true)", [person ? uuid(person) : '', JSON.stringify(headers)]);
    await tx.exec(`set local role ${role}`);
    const { rows } = await tx.query<{ answer: T }>(`select ${sql} as answer`, values);
    return rows[0]!.answer;
  });
}
