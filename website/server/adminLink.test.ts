import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AdminState } from '../../src/shared';
import { ask, testDatabase, uuid } from '../../supabase/testDatabase';
import { AdminLink } from './adminLink';

const OWNER = 1, SOMEBODY = 2, OTHER_SIGN_IN = 3;

let db: PGlite;
beforeAll(async () => {
  db = await testDatabase();
  await db.exec(`insert into auth.identities values
    ('${uuid(OWNER)}', 'twitch', '500'), ('${uuid(SOMEBODY)}', 'twitch', '600'), ('${uuid(OTHER_SIGN_IN)}', 'email', '500')`);
});
beforeEach(() => db.exec("delete from private.admin_desk; delete from private.admin_orders; delete from private.town; insert into private.town (run) values ('first')"));

const look = (person: number) => ask(db, 'authenticated', person, 'public.admin_look()');
const give = (person: number, wanted: unknown) => ask(db, 'authenticated', person, 'public.admin_order($1)', [wanted]);

function town(run = 'first', owner: string | null = '500') {
  const got: unknown[] = [];
  let n = 0, lose = false;
  const request: typeof fetch = async (_, init) => {
    const b = JSON.parse(String(init!.body));
    const answer = await ask(db, 'service_role', 0, 'public.town_admin($1, $2, $3, $4)', [b.town_run, b.channel_owner, b.state, b.done]);
    if (lose) throw new Error('lost on the way');
    return Response.json(answer);
  };
  const admin = { state: () => ({ hour: ++n }) as AdminState, order: (o: unknown) => void got.push(o) };
  const link = new AdminLink({ admin, url: 'https://db.example', secretKey: 'hush', run, owner: () => owner, fetch: request, log: () => {} });
  return { got, link, lose: (on: boolean) => (lose = on) };
}

describe('the online admin page', () => {
  it('takes orders from the owner of the channel, once each', async () => {
    const { got, link } = town();
    await link.sync();
    expect(await look(OWNER)).toEqual({ open: true, state: null });
    expect(await link.sync()).toBe(0);
    await link.sync();
    expect((await look(OWNER)).state).toMatchObject({ hour: 1 });
    expect(await give(OWNER, { do: 'skip' })).toEqual({});
    expect(await give(OWNER, { do: 'stop' })).toEqual({});
    await link.sync();
    await link.sync();
    expect(got).toEqual([{ do: 'skip' }, { do: 'stop' }]);
  });

  it.each([['another player', SOMEBODY], ['an account that only shares the number', OTHER_SIGN_IN], ['nobody', 9]])('refuses %s', async (_, person) => {
    const { got, link } = town();
    await link.sync();
    expect(await look(person)).toEqual({ refused: 'not-owner' });
    expect(await give(person, { do: 'stop' })).toEqual({ refused: 'not-owner' });
    expect(await link.sync()).toBe(10_000);
    expect(got).toEqual([]);
  });

  it.each(['public.admin_look()', "public.admin_order('{}')", "public.town_admin('first', '600')"])('is closed to people without a sign-in: %s', async (call) => {
    await expect(ask(db, 'anon', 0, call)).rejects.toThrow('permission denied');
  });

  it('does not let a signed-in person pose as the town', async () => {
    await expect(ask(db, 'authenticated', SOMEBODY, "public.town_admin('first', '600')")).rejects.toThrow('permission denied');
    await expect(ask(db, 'authenticated', OWNER, 'private.is_owner()')).rejects.toThrow('permission denied');
  });

  it('lets nobody in before the town knows whose channel it reads', async () => {
    await town('first', null).link.sync();
    expect(await look(OWNER)).toEqual({ refused: 'not-owner' });
  });

  it('does not repeat an order when an answer gets lost', async () => {
    const { got, link, lose } = town();
    await link.sync();
    await give(OWNER, { do: 'stop' });
    lose(true);
    expect(await link.sync()).toBeGreaterThan(5_000);
    lose(false);
    await link.sync();
    await link.sync();
    expect(got).toEqual([{ do: 'stop' }]);
  });

  it('drops orders that come too late, or that were meant for the town before a restart', async () => {
    const first = town();
    await first.link.sync();
    await give(OWNER, { do: 'stop' });
    await db.exec("update private.town set run = 'second'");
    await first.link.sync();
    const second = town('second');
    await second.link.sync();
    await give(OWNER, { do: 'skip' });
    await db.exec("update private.admin_orders set at = now() - interval '1 minute'");
    await second.link.sync();
    expect([first.got, second.got]).toEqual([[], []]);
    await db.exec("update private.admin_desk set town_at = now() - interval '1 minute'");
    expect(await give(OWNER, { do: 'stop' })).toEqual({ refused: 'town-closed' });
    expect(await look(OWNER)).toMatchObject({ open: false });
  });

  it('has a limit to what it takes', async () => {
    await town().link.sync();
    expect(await give(OWNER, { do: 'x'.repeat(600) })).toEqual({ refused: 'too-much' });
    for (let i = 0; i < 50; i++) await give(OWNER, { do: 'skip' });
    expect(await give(OWNER, { do: 'skip' })).toEqual({ refused: 'too-much' });
  });
});
