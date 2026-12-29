-- Players may choose which of their pets goes along with their character.
-- Such a wish travels to the town the same way. Unlike clothes and looks, the follower is one value and not a set of parts.

alter table private.wishes drop constraint wishes_part_check;
alter table private.wishes add constraint wishes_part_check check (part in ('gear', 'appearance', 'follower'));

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
    select jsonb_build_object(part, (shown -> part) || jsonb_object_agg(slot, item)) from private.wishes where user_id = player and part <> 'follower' group by part
    union all
    select jsonb_build_object(part, item) from private.wishes where user_id = player and part = 'follower'
  loop
    shown := shown || wished;
  end loop;

  hash := coalesce(md5(shown::text), 'nobody');
  return jsonb_build_object('hash', hash, 'seconds', coalesce(seconds, 0), 'open', private.town_open())
    || case when hash = known then '{}' else jsonb_build_object('view', shown) end;
end $$;

-- Without a pet to follow them, the character walks alone.
create function public.follow(wanted_pet text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me text := private.my_twitch_id();
  mine jsonb;
begin
  select view into mine from private.characters where user_id = me;
  if mine is null then return '{"refused": "no-such-character"}'; end if;
  if not private.town_open() then return '{"refused": "town-closed"}'; end if;
  -- A town that still runs a version without pets sends none.
  if not mine ? 'pets' or (wanted_pet is not null and not (mine -> 'pets') @> jsonb_build_array(jsonb_build_object('kind', wanted_pet)))
    then return '{"refused": "no-such-pet"}'; end if;

  insert into private.wishes (user_id, part, slot, item) values (me, 'follower', 'follower', wanted_pet)
  on conflict (user_id, part, slot) do update set id = default, item = excluded.item;
  return private.view_of(me, null);
end $$;

revoke all on function public.follow from public, anon, authenticated;
grant execute on function public.follow to authenticated;
