-- Everybody may look at every character. Only a character's own player may change its clothes and looks.
--
-- To show that they are the player, without a sign-in at Twitch and the email address that asks for: the page shows
-- a code, and the player types it in the stream's chat. Twitch itself says who wrote a message there.
--
-- Everybody in chat can read the code, but it only opens the page that showed it, because that page also holds a
-- long secret key, which it sends along as the header "x-page-key". A code is for one character, so it does nothing
-- when anybody else types it. It works once, and for ten minutes.

create table private.pages (
  -- Only a fingerprint, so that nobody can open a page with what is stored here.
  key_hash bytea primary key,
  -- Both are only there until somebody types the code.
  code text unique,
  address inet,
  -- Whose character it asked to open, which proves nothing yet.
  asked_for text not null,
  -- Whose character it may change: the same one, once the player has typed the code.
  user_id text check (user_id = asked_for),
  -- When it asked for the code, and later about when it was last open.
  at timestamptz not null default now(),
  check ((code is null) = (user_id is not null))
);
create index on private.pages (at);
create index on private.pages (user_id);
alter table private.pages enable row level security;

create index on private.characters (lower(view ->> 'name'));

-- Set this to false to make characters private again. Pages then only open for the player.
create function private.anyone_may_look() returns boolean
language sql immutable set search_path = '' as $$ select true $$;

-- By name, in any mix of capitals. After a change of names on Twitch two may share one for a while.
create function private.named(who text) returns text
language sql stable security definer set search_path = '' as $$
  select user_id from private.characters
  where lower(view ->> 'name') = lower(regexp_replace(trim(who), '^@', '')) order by seen_at desc limit 1;
$$;

create function private.header(which text) returns text
language sql stable set search_path = '' as $$
  select nullif(current_setting('request.headers', true), '')::jsonb ->> which;
$$;

create function private.my_key_hash() returns bytea
language sql stable set search_path = '' as $$
  select sha256(convert_to(private.header('x-page-key'), 'UTF8'));
$$;

-- Pages that still have a sign-in at Twitch go on as before.
create or replace function private.my_twitch_id() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  me text;
begin
  if auth.uid() is not null then
    return (select provider_id from auth.identities where user_id = auth.uid() and provider = 'twitch' limit 1);
  end if;
  select user_id into me from private.pages where key_hash = private.my_key_hash() and at > now() - interval '60 days';
  -- The page gets this as a 401.
  if me is null then raise sqlstate 'PT401' using message = 'This page has no character.'; end if;
  return me;
end $$;

-- As before, and keeps the page from running out.
create or replace function public.my_character(known text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me text := private.my_twitch_id();
begin
  if me is not null then
    insert into private.visits as v (user_id) values (me)
    on conflict (user_id) do update set at = now() where v.at < now() - interval '10 seconds';
    update private.pages set at = now() where key_hash = private.my_key_hash() and at < now() - interval '1 day';
  end if;
  return private.view_of(me, known);
end $$;

-- Anyone's character, only to look at. Its own player sees it through my_character().
create function public.look_up(who text, known text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  player text := private.named(who);
begin
  if player is null then return '{"refused": "no-such-character"}'; end if;
  if not private.anyone_may_look() then return '{"refused": "private"}'; end if;
  -- The town sends fresh news of characters somebody looks at, but not of the whole town at once.
  if (select count(*) from private.visits where at > now() - interval '30 seconds') < 100 then
    insert into private.visits as v (user_id) values (player)
    on conflict (user_id) do update set at = now() where v.at < now() - interval '10 seconds';
  end if;
  return private.view_of(player, known);
end $$;

create function public.ask_page(who text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  -- Set by Supabase's front door, so a visitor can't make it up.
  visitor inet := private.header('cf-connecting-ip')::inet;
  player text := private.named(who);
  fresh text;
begin
  if player is null then return '{"refused": "no-such-character"}'; end if;
  delete from private.pages
  where (code is not null and (at < now() - interval '10 minutes' or key_hash = private.my_key_hash())) or at < now() - interval '60 days';

  -- One home has a whole IPv6 network to itself.
  if family(visitor) = 6 then visitor := network(set_masklen(visitor, 64)); end if;
  if (select count(*) >= 5000 or count(*) filter (where address = visitor) >= 30 from private.pages where code is not null) then
    return '{"refused": "too-many"}';
  end if;

  loop
    fresh := lpad(floor(random() * 1000000)::int::text, 6, '0');
    insert into private.pages (key_hash, code, address, asked_for) values (sha256(convert_to(key, 'UTF8')), fresh, visitor, player) on conflict (code) do nothing;
    exit when found;
  end loop;
  return jsonb_build_object('key', key, 'code', fresh);
end $$;

-- What became of the code that this page shows.
create function public.my_page() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('open', private.town_open()) || coalesce(
    (select case when p.code is null then jsonb_build_object('name', c.view ->> 'name') else '{"waiting": true}' end
     from private.pages p left join private.characters c on c.user_id = p.user_id
     where key_hash = private.my_key_hash() and (code is null or at > now() - interval '10 minutes')),
    '{}');
$$;

create function public.leave_page(everywhere boolean default false) returns void
language sql security definer set search_path = '' as $$
  delete from private.pages
  where key_hash = private.my_key_hash()
    or (everywhere and user_id = (select user_id from private.pages where key_hash = private.my_key_hash()));
$$;

-- `typed` is a list of {code, userId}: what was typed in chat, and who Twitch says typed it.
create function public.town_pages(town_run text, typed jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  opened jsonb;
begin
  if not exists (select from private.town where run = town_run) then return '{"busy": true}'; end if;
  with now_open as (
    update private.pages p set code = null, address = null, user_id = p.asked_for, at = now()
    from jsonb_to_recordset(typed) as t (code text, "userId" text)
    where p.code = t.code and p.asked_for = t."userId" and p.at > now() - interval '10 minutes'
    returning p.user_id
  )
  select coalesce(jsonb_agg(distinct user_id), '[]') into opened from now_open;
  return jsonb_build_object('opened', opened);
end $$;

revoke all on function private.header, private.my_key_hash, private.anyone_may_look, private.named from public, anon, authenticated;
revoke all on function public.look_up, public.ask_page, public.my_page, public.leave_page, public.town_pages from public, anon, authenticated;
grant execute on function public.look_up, public.ask_page, public.my_page, public.leave_page, public.my_character, public.wear, public.restyle to anon;
grant execute on function public.town_pages to service_role;
