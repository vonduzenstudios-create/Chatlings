-- Characters survive a restart of the town.
--
-- The town program calls town_load() page by page before it opens, then town_save() every half minute with
-- whoever changed. What a save holds is up to the town: src/engine/sim/save.ts.

create table private.saves (
  -- The player's Twitch id, "resident:" and a name for the computer-run people, or "town" for the town itself.
  key text collate "C" primary key,
  data jsonb not null,
  saved_at timestamptz not null default now()
);
alter table private.saves enable row level security;

-- Makes this the town that runs now. False while another one is still running.
create function private.claim_town(town_run text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  last private.town;
begin
  select * into last from private.town for update;
  if last.run <> town_run then
    if last.seen_at > now() - interval '25 seconds' then return false; end if;
    -- Whoever was born just before a crash and never saved is gone, so their page has to go too.
    delete from private.characters c where not exists (select from private.saves s where s.key = c.user_id);
  end if;
  insert into private.town (run) values (town_run)
  on conflict (only_row) do update set run = excluded.run, seen_at = now();
  return true;
end $$;

-- One page of saves, in the order of their keys. Start with an empty after_key and go on with `last`, until it is null.
create function public.town_load(town_run text, after_key text default '', how_many integer default 500) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.claim_town(town_run) then return '{"busy": true}'; end if;
  return (
    select jsonb_build_object('saves', coalesce(jsonb_object_agg(key, data), '{}'), 'last', max(key))
    from (select key, data from private.saves where key > after_key order by key limit how_many) page
  );
end $$;

-- `saves` is an object from key to data. Only the town that loaded last may save: an older one that is still
-- running somewhere would put everybody back to how it remembers them. `closing` lets the next town start at once.
create function public.town_save(town_run text, saves jsonb, closing boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update private.town set seen_at = case when closing then '-infinity' else now() end where run = town_run;
  if not found then return '{"replaced": true}'; end if;
  insert into private.saves (key, data) select key, value from jsonb_each(saves)
  on conflict (key) do update set data = excluded.data, saved_at = now();
  return '{}';
end $$;

-- As before, except that a new run no longer empties the table.
create or replace function public.town_sync(town_run text, characters jsonb default '{}', done bigint[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  -- Once there are saves, a town has to load them before it can connect here.
  if exists (select from private.saves) then
    update private.town set seen_at = now() where run = town_run;
    if not found then return '{"busy": true}'; end if;
  elsif not private.claim_town(town_run) then
    return '{"busy": true}';
  end if;

  insert into private.characters (user_id, view) select key, value from jsonb_each(characters)
  on conflict (user_id) do update set view = excluded.view, seen_at = now();
  delete from private.wishes where id = any (done);
  delete from private.visits where at < now() - interval '1 hour';

  return jsonb_build_object(
    'watching', coalesce((select jsonb_agg(user_id) from private.visits where at > now() - interval '30 seconds'), '[]'),
    'wishes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'userId', user_id, 'part', part, 'slot', slot, 'item', item) order by id) from private.wishes), '[]')
  );
end $$;

revoke all on function private.claim_town from public, anon, authenticated;
revoke all on function public.town_load, public.town_save from public, anon, authenticated;
grant execute on function public.town_load, public.town_save to service_role;
