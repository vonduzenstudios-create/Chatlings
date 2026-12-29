import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ItemId, PetKind, Slot } from '../../src/shared';
import { ask, testDatabase, uuid } from '../../supabase/testDatabase';
import { DemoTown } from '../shared/demoTown';
import { TownLink } from './townLink';

let db: PGlite;
beforeAll(async () => {
  db = await testDatabase();
  await db.exec(`insert into auth.identities values
    ('${uuid(1)}', 'twitch', 'demo-jorm'), ('${uuid(2)}', 'twitch', 'demo-kiki'), ('${uuid(3)}', 'email', 'demo-jorm')`);
});
beforeEach(() => db.exec('delete from private.characters; delete from private.visits; delete from private.town; delete from private.saves'));

const as = <T = any>(role: string, person: number, sql: string, values: unknown[] = []) => ask<T>(db, role, person, sql, values);
const look = (person: number, known: string | null = null) => as('authenticated', person, 'public.my_character($1)', [known]);
const wear = (person: number, slot: Slot | 'tail', item: ItemId | null) => as('authenticated', person, 'public.wear($1, $2)', [slot, item]);

const restyle = (person: number, part: string | null, value: string | null) =>
  as('authenticated', person, 'public.restyle(wanted_part => $1, wanted_value => $2)', [part, value]);

const follow = (person: number, pet: PetKind | 'dragon' | null) => as('authenticated', person, 'public.follow($1)', [pet]);

function link(town: DemoTown, run = 'first') {
  const calls: { characters: Record<string, unknown>; done: number[] }[] = [];
  const request: typeof fetch = async (_, init) => {
    const body = JSON.parse(String(init!.body));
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

  it('chooses only a pet they have, in a town that knows pets', async () => {
    await link(new DemoTown()).link.sync();
    expect(await follow(1, 'dragon')).toEqual({ refused: 'no-such-pet' });
    expect(await follow(1, 'unicorn')).toEqual({ refused: 'no-such-pet' });
    expect(await follow(3, null)).toEqual({ refused: 'no-such-character' });
    await db.exec("update private.characters set view = view - 'pets' - 'follower'");
    expect(await follow(1, null)).toEqual({ refused: 'no-such-pet' });
  });

  it.each([
    ['anon', 'public.follow(null)'],
    ['authenticated', "public.town_sync('mine')"],
    ['anon', "public.restyle('hair', 'bob')"],
    ['authenticated', '(select count(*) from private.characters)'],
    ['authenticated', "private.view_of('demo-kiki', null)"],
    ['anon', 'public.my_character()'],
    ['anon', "public.wear('hat', null)"],
    ['anon', "public.town_sync('mine')"],
  ])('%s may not use %s', async (role, sql) => {
    await expect(as(role, 1, sql)).rejects.toThrow('permission denied');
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

  it('sends another pet along as asked, or none, without the page ever going back', async () => {
    const town = new DemoTown();
    const { link: l } = link(town);
    await l.sync();
    expect((await look(1)).view.follower).toBe('fox');
    for (const pet of ['duck', null, 'goat'] as const) {
      await wear(1, 'hat', pet ? 'top-hat' : null);
      await follow(1, pet);
      for (let i = 0; i < 3; i++) {
        expect((await look(1)).view).toMatchObject({ follower: pet, gear: { hat: pet ? 'top-hat' : null }, name: 'Jorm' });
        await l.sync();
      }
      expect(town.profileOfUser('demo-jorm')!.follower).toBe(pet);
    }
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
