-- The admin page: the owner of the Twitch channel gives the running town orders from any computer.
--
-- The town says who the owner is, because Twitch tells it whose channel it reads. The owner signs in with that same
-- Twitch account. The town picks the orders up here, so nobody connects to the computer that it runs on.

create table private.admin_desk (
  only_row boolean primary key default true check (only_row),
  -- The Twitch id of the channel's owner.
  owner text not null,
  -- What the page shows.
  state jsonb,
  -- When the town was last here, and when the owner last had the page open.
  town_at timestamptz not null default now(),
  owner_at timestamptz
);

create table private.admin_orders (
  id bigint generated always as identity primary key,
  wanted jsonb not null,
  at timestamptz not null default now()
);

alter table private.admin_desk enable row level security;
alter table private.admin_orders enable row level security;

-- Only by a real sign-in at Twitch. A page that was opened in any other way is never enough here,
-- so this doesn't use my_twitch_id(). A person can edit their own user_metadata, so that must never decide it either.
create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from auth.identities i join private.admin_desk d on i.provider_id = d.owner
    where i.user_id = (select auth.uid()) and i.provider = 'twitch'
  );
$$;

create function public.admin_look() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  desk private.admin_desk;
begin
  if not private.is_owner() then return '{"refused": "not-owner"}'; end if;
  update private.admin_desk set owner_at = now() where true returning * into desk;
  return jsonb_build_object('open', desk.town_at > now() - interval '30 seconds', 'state', desk.state);
end $$;

create function public.admin_order(wanted jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then return '{"refused": "not-owner"}'; end if;
  if not exists (select from private.admin_desk where town_at > now() - interval '30 seconds') then return '{"refused": "town-closed"}'; end if;
  if wanted is null or length(wanted::text) > 500 or (select count(*) from private.admin_orders) >= 50 then return '{"refused": "too-much"}'; end if;
  insert into private.admin_orders (wanted) values (wanted);
  return '{}';
end $$;

-- `done` is the last order that the town has carried out. A town that has only just started sends null:
-- it must not do again what an earlier one was told.
create function public.town_admin(town_run text, channel_owner text, state jsonb default null, done bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  desk private.admin_desk;
begin
  if not exists (select from private.town where run = town_run) then return '{"busy": true}'; end if;
  insert into private.admin_desk as d (owner, state) values (channel_owner, town_admin.state)
  on conflict (only_row) do update set
    owner = excluded.owner, town_at = now(),
    -- An old state is of no use to a page that opens later. That one waits for the first new one.
    state = excluded.state
  returning * into desk;
  -- Nor may an order come as a surprise long after it was given.
  delete from private.admin_orders o where done is null or o.id <= done or o.at < now() - interval '30 seconds';
  return jsonb_build_object(
    'watching', coalesce(desk.owner_at > now() - interval '15 seconds', false),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'wanted', o.wanted) order by o.id) from private.admin_orders o), '[]')
  );
end $$;

revoke all on function private.is_owner from public, anon, authenticated;
revoke all on function public.admin_look, public.admin_order, public.town_admin from public, anon, authenticated;
grant execute on function public.admin_look, public.admin_order to authenticated;
grant execute on function public.town_admin to service_role;
