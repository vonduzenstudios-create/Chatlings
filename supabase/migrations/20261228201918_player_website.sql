-- The meeting place between the town and the player website.
--
-- The town program calls town_sync() every few seconds: it hands over characters and takes home the clothes
-- players asked for. Players call my_character() and wear(), which only ever touch their own character.
-- Nobody can reach the tables directly: they are in a schema that the web address does not serve.

create schema private;
revoke all on schema private from public, anon, authenticated;

create table private.characters (
  -- The player's Twitch id, the same id their chat messages carry.
  user_id text primary key,
  -- What the page shows, as in website/shared/api.ts.
  view jsonb not null,
  seen_at timestamptz not null default now()
);

-- Clothes a player asked for and the town has not picked up yet. The latest choice for a slot wins.
create table private.wishes (
  id bigint generated always as identity,
  user_id text not null references private.characters on delete cascade,
  slot text not null,
  item text,
  primary key (user_id, slot)
);

-- Who has the page open, so that the town sends news of them more often.
create table private.visits (
  user_id text primary key,
  at timestamptz not null default now()
);

create table private.town (
  only_row boolean primary key default true check (only_row),
  -- Differs every time the town program starts.
  run text not null,
  seen_at timestamptz not null default now()
);

alter table private.characters enable row level security;
alter table private.wishes enable row level security;
alter table private.visits enable row level security;
alter table private.town enable row level security;

-- Taken from the sign-in itself. A player can edit their own user_metadata, so that must never decide this.
create function private.my_twitch_id() returns text
language sql stable security definer set search_path = '' as $$
  select provider_id from auth.identities where user_id = (select auth.uid()) and provider = 'twitch' limit 1;
$$;

create function private.town_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from private.town where seen_at > now() - interval '45 seconds');
$$;

-- A character with the clothes they are about to have on. `known` is the hash the page got last time:
-- while nothing has changed, the view is left out to save traffic.
create function private.view_of(player text, known text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  shown jsonb;
  seconds double precision;
  hash text;
begin
  select
    c.view || jsonb_build_object('gear', (c.view -> 'gear') || coalesce(
      (select jsonb_object_agg(w.slot, w.item) from private.wishes w where w.user_id = c.user_id), '{}')),
    extract(epoch from now() - c.seen_at)
  into shown, seconds
  from private.characters c where c.user_id = player;

  hash := coalesce(md5(shown::text), 'nobody');
  return jsonb_build_object('hash', hash, 'seconds', coalesce(seconds, 0), 'open', private.town_open())
    || case when hash = known then '{}' else jsonb_build_object('view', shown) end;
end $$;

create function public.my_character(known text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me text := private.my_twitch_id();
begin
  if me is not null then
    insert into private.visits as v (user_id) values (me)
    on conflict (user_id) do update set at = now() where v.at < now() - interval '10 seconds';
  end if;
  return private.view_of(me, known);
end $$;

create function public.wear(wanted_slot text, wanted_item text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me text := private.my_twitch_id();
  mine jsonb;
begin
  select view into mine from private.characters where user_id = me;
  if mine is null then return '{"refused": "no-such-character"}'; end if;
  if not private.town_open() then return '{"refused": "town-closed"}'; end if;
  if wanted_slot is null or not (mine -> 'gear') ? wanted_slot then return '{"refused": "wrong-slot"}'; end if;
  if wanted_item is not null and not (mine -> 'owned') ? wanted_item then return '{"refused": "not-owned"}'; end if;

  insert into private.wishes (user_id, slot, item) values (me, wanted_slot, wanted_item)
  on conflict (user_id, slot) do update set id = default, item = excluded.item;
  return private.view_of(me, null);
end $$;

-- `characters` is an object from Twitch id to view. `done` lists the wishes the town has dealt with;
-- it sends those together with the characters as they look afterwards.
create function public.town_sync(town_run text, characters jsonb default '{}', done bigint[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  last private.town;
begin
  select * into last from private.town for update;
  if last.run <> town_run then
    -- Two towns would keep wiping each other's people.
    if last.seen_at > now() - interval '25 seconds' then return '{"busy": true}'; end if;
    -- A town that starts again starts empty, so its old characters are gone.
    -- Supabase refuses a delete that has no condition.
    delete from private.characters where true;
  end if;
  insert into private.town (run) values (town_run)
  on conflict (only_row) do update set run = excluded.run, seen_at = now();

  insert into private.characters (user_id, view) select key, value from jsonb_each(characters)
  on conflict (user_id) do update set view = excluded.view, seen_at = now();
  delete from private.wishes where id = any (done);
  delete from private.visits where at < now() - interval '1 hour';

  return jsonb_build_object(
    'watching', coalesce((select jsonb_agg(user_id) from private.visits where at > now() - interval '30 seconds'), '[]'),
    'wishes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'userId', user_id, 'slot', slot, 'item', item) order by id) from private.wishes), '[]')
  );
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.my_character, public.wear, public.town_sync from public, anon, authenticated;
grant execute on function public.my_character, public.wear to authenticated;
grant execute on function public.town_sync to service_role;
