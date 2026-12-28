-- Players may change how their character looks, not only what they wear.
-- Such a wish travels to the town the same way, marked with the part of the view it changes.

alter table private.wishes add column part text not null default 'gear' check (part in ('gear', 'appearance'));
alter table private.wishes drop constraint wishes_pkey;
alter table private.wishes add primary key (user_id, part, slot);

create or replace function private.view_of(player text, known text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  shown jsonb;
  wished jsonb;
  seconds double precision;
  hash text;
begin
  select view, extract(epoch from now() - seen_at) into shown, seconds from private.characters where user_id = player;
  -- With the changes they are about to have.
  for wished in
    select jsonb_build_object(part, (shown -> part) || jsonb_object_agg(slot, item)) from private.wishes where user_id = player group by part
  loop
    shown := shown || wished;
  end loop;

  hash := coalesce(md5(shown::text), 'nobody');
  return jsonb_build_object('hash', hash, 'seconds', coalesce(seconds, 0), 'open', private.town_open())
    || case when hash = known then '{}' else jsonb_build_object('view', shown) end;
end $$;

create or replace function public.wear(wanted_slot text, wanted_item text default null) returns jsonb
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

  insert into private.wishes (user_id, part, slot, item) values (me, 'gear', wanted_slot, wanted_item)
  on conflict (user_id, part, slot) do update set id = default, item = excluded.item;
  return private.view_of(me, null);
end $$;

-- Only the town knows every value a look can have, and it leaves things as they were when it gets an unknown one.
create function public.restyle(wanted_part text, wanted_value text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me text := private.my_twitch_id();
  mine jsonb;
begin
  select view into mine from private.characters where user_id = me;
  if mine is null then return '{"refused": "no-such-character"}'; end if;
  if not private.town_open() then return '{"refused": "town-closed"}'; end if;
  -- A town that still runs a version without changeable looks sends no body.
  if wanted_part is null or wanted_value is null or length(wanted_value) > 40
    or not (mine -> 'appearance') ?& array['body', wanted_part] then return '{"refused": "no-such-look"}'; end if;

  insert into private.wishes (user_id, part, slot, item) values (me, 'appearance', wanted_part, wanted_value)
  on conflict (user_id, part, slot) do update set id = default, item = excluded.item;
  return private.view_of(me, null);
end $$;

create or replace function public.town_sync(town_run text, characters jsonb default '{}', done bigint[] default '{}') returns jsonb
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
    'wishes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'userId', user_id, 'part', part, 'slot', slot, 'item', item) order by id) from private.wishes), '[]')
  );
end $$;

revoke all on function public.restyle from public, anon, authenticated;
grant execute on function public.restyle to authenticated;
