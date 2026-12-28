import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ChatInput } from '../src/shared';
import { Sim } from '../src/engine/sim/sim';
import { ask, testDatabase, uuid } from '../supabase/testDatabase';
import { TownSaves } from './saves';

let db: PGlite;
beforeAll(async () => {
  db = await testDatabase();
  await db.exec(`insert into auth.identities values ('${uuid(1)}', 'twitch', '11')`);
});
beforeEach(() => db.exec('delete from private.saves; delete from private.characters; delete from private.town'));

const born = (userId: string, name: string) => ({ userId, name, color: null, command: 'birth', text: '!birth', at: 0 }) as unknown as ChatInput;
const minutePasses = () => db.exec("update private.town set seen_at = now() - interval '1 minute'");
const service = (sql: string, values: unknown[] = []) => ask(db, 'service_role', 0, sql, values);

/** A town with its own connection to the database, which can be cut. */
function open(run: string, sim = new Sim({ seed: 7 })) {
  const lines: string[] = [];
  const net = { down: false, calls: [] as { name: string; keys: string[] }[], waits: 0, onWait: async () => {} };
  const request: typeof fetch = async (url, init) => {
    if (net.down) throw new Error('no internet');
    const name = String(url).split('/').at(-1)!;
    const body = JSON.parse(String(init!.body)) as Record<string, unknown>;
    net.calls.push({ name, keys: Object.keys(body.saves ?? {}) });
    const names = Object.keys(body);
    return Response.json(await service(`public.${name}(${names.map((k, i) => `${k} => $${i + 1}`).join(', ')})`, Object.values(body)));
  };
  const saves = new TownSaves({ sim, url: 'https://db.example', secretKey: 'hush', run, fetch: request, log: (l) => lines.push(l), wait: async () => { net.waits++; await net.onWait(); } });
  return { sim, lines, net, saves };
}

describe('saving the town', () => {
  it('brings players back after a clean stop, at once', async () => {
    const first = open('1');
    await first.saves.load();
    first.sim.hear(born('11', 'Ada'));
    first.sim.tick(60);
    first.sim.byUser.get('11')!.coins = 42;
    expect(await first.saves.close()).toBe(true);

    const second = open('2');
    await second.saves.load();
    expect(second.net.waits).toBe(0);
    expect(second.sim.profileOfUser('11')).toMatchObject({ name: 'Ada', coins: 42 });
    expect(second.sim.profileOfUser('11')!.age).toBeCloseTo(60, 0);
    expect(second.lines).toEqual(['Saved characters: 1 player is back in town.']);
  });

  it('after a crash, waits until the old town must be gone, and loses only what was not saved', async () => {
    const first = open('1');
    await first.saves.load();
    first.sim.hear(born('11', 'Ada'));
    await first.saves.save();
    first.sim.hear(born('22', 'Late'));
    await service('public.town_sync($1, $2)', ['1', { 11: { name: 'Ada' }, 22: { name: 'Late' } }]);

    const second = open('2');
    second.net.onWait = async () => void (await minutePasses());
    await second.saves.load();
    expect(second.net.waits).toBe(1);
    expect([...second.sim.byUser.keys()]).toEqual(['11']);
    // Nobody keeps a page for a character who no longer exists.
    expect((await db.query('select user_id from private.characters')).rows).toEqual([{ user_id: '11' }]);
  });

  it('does not open without the characters while the database is away', async () => {
    const first = open('1');
    first.sim.hear(born('11', 'Ada'));
    await first.saves.load();
    await first.saves.close();

    const second = open('2');
    second.net.down = true;
    second.net.onWait = async () => { if (second.net.waits === 3) second.net.down = false; };
    await second.saves.load();
    expect(second.net.waits).toBe(3);
    expect(second.sim.byUser.has('11')).toBe(true);
    expect(second.lines).toHaveLength(2);
    expect(second.lines.join()).not.toContain('hush');
  });

  it('sends what it could not send before, and only what changed', async () => {
    const { sim, saves, net } = open('1');
    await saves.load();
    await saves.save();
    net.down = true;
    sim.hear(born('11', 'Ada'));
    expect(await saves.save()).toBe(false);
    net.down = false;
    expect(await saves.save()).toBe(true);
    expect(net.calls.at(-1)!.keys.sort()).toEqual(['11', 'town']);
    expect(await saves.save()).toBe(true);
    expect(net.calls.at(-1)!.keys).toEqual(['town']);
  });

  it('never lets an old town write over the one that replaced it', async () => {
    const first = open('1');
    await first.saves.load();
    first.sim.hear(born('11', 'Ada'));
    await first.saves.save();
    await minutePasses();

    const second = open('2');
    await second.saves.load();
    second.sim.byUser.get('11')!.coins = 500;
    await second.saves.close();
    await minutePasses();

    let replaced = 0;
    first.sim.byUser.get('11')!.coins = 1;
    first.saves.start(() => replaced++);
    expect(await first.saves.close()).toBe(false);
    expect(replaced).toBeGreaterThan(0);
    expect(await service("public.town_sync('1')")).toEqual({ busy: true });

    const third = open('3');
    await third.saves.load();
    expect(third.sim.byUser.get('11')!.coins).toBe(500);
  });

  it('keeps a town with thousands of players', async () => {
    const first = open('1');
    await first.saves.load();
    for (let i = 0; i < 2000; i++) first.sim.hear(born(`${1000 + i}`, `Viewer ${i}`));
    expect(await first.saves.close()).toBe(true);
    const second = open('2');
    await second.saves.load();
    expect(second.sim.byUser.size).toBe(2000);
    expect(second.sim.characters).toHaveLength(2050);
  }, 60_000);

  it.each([['anon', 0], ['authenticated', 1]] as const)('is closed to %s', async (role, person) => {
    await expect(ask(db, role, person, "public.town_load('x')")).rejects.toThrow('permission denied');
    await expect(ask(db, role, person, "public.town_save('x', '{}')")).rejects.toThrow('permission denied');
    await expect(ask(db, role, person, "private.claim_town('x')")).rejects.toThrow('permission denied');
    await expect(ask(db, role, person, '(select count(*) from private.saves)')).rejects.toThrow('permission denied');
  });
});
