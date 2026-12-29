import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemId, Slot } from '../../src/shared';
import { ask, testDatabase, uuid } from '../../supabase/testDatabase';
import { DemoTown } from '../shared/demoTown';
import { TownLink } from './townLink';

let db: PGlite;
beforeAll(async () => {
  db = await testDatabase();
  await db.exec(`insert into auth.identities values
    ('${uuid(1)}', 'twitch', 'demo-jorm'), ('${uuid(2)}', 'twitch', 'demo-kiki'), ('${uuid(3)}', 'email', 'demo-jorm')`);
});
beforeEach(() => db.exec('delete from private.pages; delete from private.characters; delete from private.visits; delete from private.town; delete from private.saves'));

const as = <T = any>(role: string, who: number | Record<string, string>, sql: string, values: unknown[] = []) => ask<T>(db, role, who, sql, values);
const look = (person: number, known: string | null = null) => as('authenticated', person, 'public.my_character($1)', [known]);
const wear = (person: number, slot: Slot | 'tail', item: ItemId | null) => as('authenticated', person, 'public.wear($1, $2)', [slot, item]);

const restyle = (person: number, part: string | null, value: string | null) =>
  as('authenticated', person, 'public.restyle(wanted_part => $1, wanted_value => $2)', [part, value]);

function link(town: DemoTown, run = 'first') {
  const calls: { characters: Record<string, unknown>; done: number[] }[] = [];
  const request: typeof fetch = async (url, init) => {
    const body = JSON.parse(String(init!.body));
    if (String(url).endsWith('/town_pages')) return Response.json(await as('service_role', 0, 'public.town_pages($1, $2)', [body.town_run, JSON.stringify(body.typed)]));
    calls.push(body);
    return Response.json(await as('service_role', 0, 'public.town_sync($1, $2, $3)', [body.town_run, body.characters, body.done]));
  };
  const lines: string[] = [];
  return { calls, lines, link: new TownLink({ town, url: 'https://db.example', secretKey: 'hush', run, fetch: request, log: (l) => lines.push(l) }) };
}

describe('what a signed-in player can do', () => {
  it('sees their own character and nobody else’s', async () => {
    await link(new DemoTown()).link.sync();
    expect((await look(1)).view.name).toBe('Jorm');
    expect((await look(2)).view.name).toBe('KikiPlays');
  });

  it('sees nothing without a Twitch sign-in, whatever id another provider gives', async () => {
    await link(new DemoTown()).link.sync();
    expect((await look(3)).view).toBeNull();
    expect(await wear(3, 'hat', null)).toEqual({ refused: 'no-such-character' });
  });

  it('gets the character again only when something changed', async () => {
    const { link: l } = link(new DemoTown());
    await l.sync();
    const { hash } = await look(1);
    expect(await look(1, hash)).not.toHaveProperty('view');
    await wear(1, 'hat', 'top-hat');
    expect((await look(1, hash)).view.gear.hat).toBe('top-hat');
  });

  it.each([
    ['an item they never found', 'hat', 'party-hat', 'not-owned'],
    ['a slot that does not exist', 'tail', null, 'wrong-slot'],
  ] as const)('cannot put on %s', async (_, slot, item, refused) => {
    await link(new DemoTown()).link.sync();
    expect(await wear(1, slot, item)).toEqual({ refused });
  });

  it('cannot change clothes while the town is closed', async () => {
    await link(new DemoTown()).link.sync();
    await db.exec("update private.town set seen_at = now() - interval '2 minutes'");
    expect(await wear(1, 'hat', 'top-hat')).toEqual({ refused: 'town-closed' });
    expect(await look(1)).toMatchObject({ open: false, view: { name: 'Jorm' } });
  });

  it.each([
    ['a part that does not exist', 'tail', 'long'],
    ['no part', null, 'long'],
    ['no value', 'hair', null],
    ['a very long value', 'hair', 'x'.repeat(41)],
  ])('cannot restyle %s', async (_, part, value) => {
    await link(new DemoTown()).link.sync();
    expect(await restyle(1, part, value)).toEqual({ refused: 'no-such-look' });
  });

  it('cannot change looks in a town that runs a version without them', async () => {
    await link(new DemoTown()).link.sync();
    await db.exec("update private.characters set view = view #- '{appearance,body}'");
    expect(await restyle(1, 'skin', '#5d3823')).toEqual({ refused: 'no-such-look' });
  });

  it.each([
    ['authenticated', "public.town_sync('mine')"],
    ['authenticated', '(select count(*) from private.characters)'],
    ['authenticated', "private.view_of('demo-kiki', null)"],
    ['anon', "public.town_sync('mine')"],
    ['anon', "public.town_pages('mine', '[]')"],
    ['authenticated', "public.town_pages('mine', '[]')"],
    ['anon', '(select count(*) from private.pages)'],
    ['anon', "private.header('x-page-key')"],
    ['anon', "private.view_of('demo-kiki', null)"],
  ])('%s may not use %s', async (role, sql) => {
    await expect(as(role, 1, sql)).rejects.toThrow('permission denied');
  });
});

describe('looking at somebody by name', () => {
  const lookUp = (who: string, known: string | null = null) => as('anon', 0, 'public.look_up($1, $2)', [who, known]);

  it('shows them to everybody, in any mix of capitals', async () => {
    await link(new DemoTown()).link.sync();
    for (const name of ['Jorm', ' @jorm ', 'JORM']) expect(await lookUp(name)).toMatchObject({ open: true, view: { name: 'Jorm' } });
    expect(await lookUp('Jorm', (await lookUp('Jorm')).hash)).not.toHaveProperty('view');
    expect(await lookUp('Nobody')).toEqual({ refused: 'no-such-character' });
    expect(await lookUp('%')).toEqual({ refused: 'no-such-character' });
  });

  it('brings fresh news from the town, but not of everybody at once', async () => {
    const { link: l } = link(new DemoTown());
    await l.sync();
    await lookUp('Jorm');
    const watched = async () => (await db.query('select 1 from private.visits')).rows.length;
    expect(await watched()).toBe(1);
    await db.exec("insert into private.visits select 'v' || n from generate_series(1, 99) n");
    await lookUp('KikiPlays');
    expect(await watched()).toBe(100);
  });

  it('can be switched off, and then a code still opens a character for its player', async () => {
    const { link: l } = link(new DemoTown());
    await l.sync();
    const source = "create or replace function private.anyone_may_look() returns boolean language sql immutable set search_path = '' as ";
    await db.exec(`${source}'select false'`);
    try {
      expect(await lookUp('Jorm')).toEqual({ refused: 'private' });
      const { key, code } = await as('anon', 0, "public.ask_page('Jorm')");
      l.openPage({ code, userId: 'demo-jorm' });
      await l.sync();
      expect((await as('anon', { 'x-page-key': key }, 'public.my_character()')).view.name).toBe('Jorm');
    } finally {
      await db.exec(`${source}'select true'`);
    }
  });
});

describe('changing a character with a code from chat', () => {
  const ask = (who = 'Jorm', address = '1.2.3.4', key?: string) =>
    as<{ key: string; code: string; refused?: string }>('anon', { 'cf-connecting-ip': address, ...(key ? { 'x-page-key': key } : {}) }, 'public.ask_page($1)', [who]);
  const by = <T = any>(key: string, sql: string, values: unknown[] = []) => as<T>('anon', { 'x-page-key': key }, sql, values);
  const state = (key: string) => by(key, 'public.my_page()');
  const typed = { jorm: (code: string) => ({ code, userId: 'demo-jorm' }), kiki: (code: string) => ({ code, userId: 'demo-kiki' }) };

  let town: DemoTown;
  let l: TownLink;
  beforeEach(async () => {
    ({ link: l } = link((town = new DemoTown())));
    await l.sync();
  });

  /** Everything that changes or opens a character is refused, and nothing reaches the town. */
  const expectRefused = async (key: string) => {
    for (const sql of ['public.my_character()', "public.wear('hat', 'top-hat')", "public.wear('hat', null)", "public.restyle('hair', 'afro')"]) {
      await expect(by(key, sql)).rejects.toMatchObject({ code: 'PT401' });
    }
    expect((await db.query('select 1 from private.wishes')).rows).toEqual([]);
  };

  it('works for the player who typed it, on that page only', async () => {
    const [mine, other] = [await ask(), await ask()];
    expect(mine.code).toMatch(/^\d{6}$/);
    expect(await state(mine.key)).toEqual({ open: true, waiting: true });
    await expectRefused(mine.key);
    l.openPage(typed.jorm(mine.code));
    await l.sync();
    expect(await state(mine.key)).toEqual({ open: true, name: 'Jorm' });
    expect((await by(mine.key, "public.wear('hat', 'top-hat')")).view.gear.hat).toBe('top-hat');
    expect((await by(mine.key, "public.restyle('hair', 'afro')")).view.appearance.hair).toBe('afro');
    await l.sync();
    await l.sync();
    expect(town.profileOfUser('demo-jorm')).toMatchObject({ gear: { hat: 'top-hat' }, appearance: { hair: 'afro' } });
    expect(await state(other.key)).toEqual({ open: true, waiting: true });
    await expectRefused(other.key);
  });

  it('never reaches anybody else’s character', async () => {
    const before = structuredClone(town.profileOfUser('demo-kiki')!);
    const { key, code } = await ask();
    l.openPage(typed.jorm(code));
    await l.sync();
    await by(key, "public.restyle('hair', 'afro')");
    await by(key, "public.wear('hat', null)");
    await l.sync();
    expect(town.profileOfUser('demo-kiki')).toMatchObject({ gear: before.gear, appearance: before.appearance });
    // Looking at somebody else with that key opens nothing more.
    await by(key, "public.look_up('KikiPlays')");
    expect((await by(key, 'public.my_character()')).view.name).toBe('Jorm');
  });

  it('does nothing when somebody else types it, before or after the player', async () => {
    const { key, code } = await ask();
    l.openPage(typed.kiki(code));
    await l.sync();
    expect(await state(key)).toEqual({ open: true, waiting: true });
    await expectRefused(key);
    l.openPage(typed.kiki(code));
    l.openPage(typed.jorm(code));
    await l.sync();
    expect((await by(key, 'public.my_character()')).view.name).toBe('Jorm');
    l.openPage(typed.kiki(code));
    await l.sync();
    expect((await by(key, 'public.my_character()')).view.name).toBe('Jorm');
  });

  it('works once', async () => {
    const { key, code } = await ask();
    l.openPage(typed.jorm(code));
    await l.sync();
    await by(key, 'public.leave_page()');
    l.openPage(typed.jorm(code));
    await l.sync();
    expect(await state(key)).toEqual({ open: true });
    await expectRefused(key);
  });

  it('runs out after ten minutes', async () => {
    const { key, code } = await ask();
    await db.exec("update private.pages set at = now() - interval '11 minutes'");
    l.openPage(typed.jorm(code));
    await l.sync();
    expect(await state(key)).toEqual({ open: true });
    await expectRefused(key);
  });

  it('closes a page that nobody opened for 60 days', async () => {
    const { key, code } = await ask();
    l.openPage(typed.jorm(code));
    await l.sync();
    await db.exec("update private.pages set at = now() - interval '59 days'");
    expect((await by(key, 'public.my_character()')).view.name).toBe('Jorm');
    await db.exec("update private.pages set at = now() - interval '61 days'");
    await expectRefused(key);
  });

  it('is refused without the key, with a guessed one, and with the code or its fingerprint as key', async () => {
    const { code, key } = await ask();
    l.openPage(typed.jorm(code));
    await l.sync();
    const { rows } = await db.query<{ hash: string }>("select encode(key_hash, 'hex') as hash from private.pages");
    for (const guess of ['', 'guess', code, rows[0]!.hash, key.toUpperCase() + ' ']) await expectRefused(guess);
    await expect(as('anon', 0, "public.wear('hat', null)")).rejects.toMatchObject({ code: 'PT401' });
  });

  it('does not keep the key itself, nor the address once the page is open', async () => {
    const { key, code } = await ask();
    l.openPage(typed.jorm(code));
    await l.sync();
    const { rows } = await db.query<{ row: string }>('select row_to_json(p)::text as row from private.pages p');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.row).not.toContain(key);
    expect(JSON.parse(rows[0]!.row)).toMatchObject({ code: null, address: null });
  });

  it('replaces the old code when a page asks for another', async () => {
    const first = await ask();
    const second = await ask('KikiPlays', '1.2.3.4', first.key);
    expect(await state(first.key)).toEqual({ open: true });
    expect(await state(second.key)).toEqual({ open: true, waiting: true });
    expect(await ask('Nobody')).toEqual({ refused: 'no-such-character' });
  });

  it('gives one address only so many codes at a time', async () => {
    for (let i = 0; i < 30; i++) expect(await ask('Jorm', `2001:db8:1:1::${i + 1}`)).toHaveProperty('code');
    expect(await ask('Jorm', '2001:db8:1:1::ffff')).toEqual({ refused: 'too-many' });
    expect(await ask('Jorm', '2001:db8:1:2::1')).toHaveProperty('code');
  });

  it('closes one page, or every page of that character', async () => {
    const pages = [await ask(), await ask(), await ask(), await ask('KikiPlays')] as const;
    for (const { code } of pages.slice(0, 3)) l.openPage(typed.jorm(code));
    l.openPage(typed.kiki(pages[3].code));
    await l.sync();
    const names = () => Promise.all(pages.map(async (p) => (await state(p.key)).name));
    await by(pages[0].key, 'public.leave_page()');
    expect(await names()).toEqual([undefined, 'Jorm', 'Jorm', 'KikiPlays']);
    // A page that is already closed closes nobody else's.
    await by(pages[0].key, 'public.leave_page(true)');
    await by(pages[1].key, 'public.leave_page(true)');
    expect(await names()).toEqual([undefined, undefined, undefined, 'KikiPlays']);
  });

  it('is soon, also while nobody has the page open', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      l.start();
      await vi.waitFor(async () => expect((await state('x')).open).toBe(true));
      await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));
      const { key, code } = await ask();
      l.openPage(typed.jorm(code));
      await vi.advanceTimersByTimeAsync(1_000);
      await vi.waitFor(async () => expect((await state(key)).name).toBe('Jorm'));
      await l.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the town', () => {
  it('dresses a character as asked, without the page ever going back to the old clothes', async () => {
    const town = new DemoTown();
    const { link: l, calls } = link(town);
    await l.sync();
    await wear(1, 'hat', 'captains-cap');
    await wear(1, 'hat', 'top-hat');
    const hats = [(await look(1)).view.gear.hat];
    for (let i = 0; i < 3; i++) {
      await l.sync();
      hats.push((await look(1)).view.gear.hat);
    }
    expect(town.profileOfUser('demo-jorm')?.gear.hat).toBe('top-hat');
    expect(hats).toEqual(Array(4).fill('top-hat'));
    expect(calls.map((c) => c.done.length)).toEqual([0, 0, 1, 0]);
  });

  it('changes a look and clothes as asked, without the page ever going back', async () => {
    const town = new DemoTown();
    const { link: l } = link(town);
    await l.sync();
    await wear(1, 'hat', 'top-hat');
    await restyle(1, 'hair', 'afro');
    await restyle(1, 'hair', 'pigtails');
    await restyle(1, 'body', 'curvy');
    for (let i = 0; i < 4; i++) {
      expect((await look(1)).view).toMatchObject({ gear: { hat: 'top-hat' }, appearance: { hair: 'pigtails', body: 'curvy' } });
      await l.sync();
    }
    expect(town.profileOfUser('demo-jorm')!.appearance).toMatchObject({ hair: 'pigtails', body: 'curvy' });
    expect(town.profileOfUser('demo-kiki')!.appearance.hair).toBe(new DemoTown().profileOfUser('demo-kiki')!.appearance.hair);
  });

  it('leaves a look alone when it does not know the wish, and the page follows', async () => {
    const town = new DemoTown();
    const { hair } = town.profileOfUser('demo-jorm')!.appearance;
    const { link: l } = link(town);
    await l.sync();
    await restyle(1, 'hair', 'on-fire');
    await l.sync();
    await l.sync();
    expect((await look(1)).view.appearance.hair).toBe(hair);
  });

  it('refuses what the character no longer owns, and the page follows', async () => {
    const town = new DemoTown();
    const { link: l } = link(town);
    await l.sync();
    await wear(1, 'hat', 'top-hat');
    town.equip = () => ({ ok: false, reason: 'not-owned' });
    await l.sync();
    await l.sync();
    expect((await look(1)).view.gear.hat).toBe('rain-hat');
  });

  it('sends news of a watched character every time, and of the others now and then', async () => {
    const town = new DemoTown();
    const { link: l, calls } = link(town);
    const start = Date.now();
    await look(1);
    expect(await l.sync(start)).toBe(3000);
    for (const seconds of [3, 6, 400]) {
      town.tick(60);
      await l.sync(start + seconds * 1000);
    }
    expect(calls.map((c) => Object.keys(c.characters).includes('demo-jorm'))).toEqual([true, true, true, true]);
    expect(calls.map((c) => Object.keys(c.characters).includes('demo-tavi'))).toEqual([true, false, false, true]);
  });

  it('forgets the characters of an earlier run, but never those of a town that is still running', async () => {
    await link(new DemoTown()).link.sync();
    const second = link(new DemoTown(), 'second');
    await second.link.sync();
    expect(second.lines[0]).toContain('another town');
    expect((await look(1)).view.name).toBe('Jorm');

    await db.exec("update private.town set seen_at = now() - interval '1 minute'");
    await as('service_role', 0, "public.town_sync('third')");
    expect((await look(1)).view).toBeNull();
  });

  it('keeps trying, more and more slowly, when the database is away', async () => {
    const lines: string[] = [];
    const l = new TownLink({ town: new DemoTown(), url: 'https://db.example', secretKey: 'hush', run: 'x', log: (s) => lines.push(s), fetch: async () => new Response('down', { status: 503 }) });
    expect([await l.sync(), await l.sync(), await l.sync(), await l.sync()]).toEqual([10_000, 20_000, 40_000, 60_000]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain('hush');
  });
});
