-- Phase 0 foundation: tenancy, events, settings, profiles, roles and RLS.
-- See docs/spec.md §3 (tenancy), §4 (roles), §6 (data model).

-- ─── Shared helpers ──────────────────────────────────────────────────────────

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ─── Enums ───────────────────────────────────────────────────────────────────

create type public.event_status as enum
  ('planning', 'signups', 'scheduling', 'live', 'reconciling', 'closed');

create type public.event_role as enum
  ('director', 'organizer', 'treasurer', 'leader', 'driver', 'dancer');

-- Organizer permission areas (spec §4).
create type public.organizer_area as enum
  ('venues', 'signups', 'schedule', 'timesheets', 'money', 'followups');

-- ─── Tables ──────────────────────────────────────────────────────────────────

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  studio_address text,
  studio_lat double precision,
  studio_lng double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per signed-in user (auth.users), created by trigger on sign-up.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Who belongs to an organization at all. Org admins (the director) manage it.
-- Needed because venues persist across years and are not tied to one event.
create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, profile_id)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  starts_on date,
  ends_on date,
  timezone text not null default 'America/New_York',
  status public.event_status not null default 'planning',
  hours_review_deadline timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

-- Business settings live here, never in code (CLAUDE.md "Rules of the road").
-- Defaults are the 2026 values.
create table public.event_settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null unique references public.events (id) on delete cascade,
  geofence_radius_m integer not null default 400 check (geofence_radius_m > 0),
  punch_rounding_minutes integer not null default 15 check (punch_rounding_minutes >= 0),
  leader_multiplier numeric(4, 2) not null default 1.5 check (leader_multiplier >= 1),
  arrival_buffer_minutes integer not null default 15 check (arrival_buffer_minutes >= 0),
  mileage_rate_cents integer check (mileage_rate_cents >= 0), -- set after logs are in
  wage_rounding text not null default 'floor_cent' check (wage_rounding in ('floor_cent')),
  default_show_minutes integer not null default 15 check (default_show_minutes > 0),
  travel_buffer_minutes integer not null default 10 check (travel_buffer_minutes >= 0),
  set_list jsonb not null default '[]'::jsonb,
  announcement_template text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Roles are per event and can overlap (spec §4). Organizer areas apply to
-- the organizer role; directors have every area.
create table public.event_roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.event_role not null,
  areas public.organizer_area[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, profile_id, role)
);

create index on public.organization_members (profile_id);
create index on public.events (organization_id);
create index on public.event_roles (profile_id);
create index on public.event_roles (event_id);

-- updated_at triggers
create trigger set_updated_at before update on public.organizations
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.organization_members
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.events
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.event_settings
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.event_roles
  for each row execute function public.set_updated_at();

-- Keep organization_id on child rows consistent with their event.
create or replace function public.check_event_org()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.events e
    where e.id = new.event_id and e.organization_id = new.organization_id
  ) then
    raise exception 'organization_id does not match event %', new.event_id;
  end if;
  return new;
end;
$$;

create trigger check_event_org before insert or update on public.event_settings
  for each row execute function public.check_event_org();
create trigger check_event_org before insert or update on public.event_roles
  for each row execute function public.check_event_org();

-- Every event gets a settings row with the defaults.
create or replace function public.create_event_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.event_settings (organization_id, event_id)
  values (new.organization_id, new.id);
  return new;
end;
$$;

create trigger create_event_settings after insert on public.events
  for each row execute function public.create_event_settings();

-- Create a profile when someone signs in for the first time.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── Permission helpers (security definer avoids RLS recursion) ─────────────

create or replace function public.is_org_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = org and m.profile_id = (select auth.uid())
  );
$$;

create or replace function public.is_org_admin(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = org and m.profile_id = (select auth.uid()) and m.is_admin
  );
$$;

create or replace function public.has_event_role(evt uuid, roles public.event_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_roles r
    where r.event_id = evt and r.profile_id = (select auth.uid()) and r.role = any (roles)
  );
$$;

-- Director, or an organizer granted this area for the event.
create or replace function public.has_area(evt uuid, area public.organizer_area)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_roles r
    where r.event_id = evt
      and r.profile_id = (select auth.uid())
      and (r.role = 'director' or (r.role = 'organizer' and area = any (r.areas)))
  );
$$;

-- Director or organizer of any event in the org (for year-to-year data like venues).
create or replace function public.is_org_staff(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_org_admin(org) or exists (
    select 1 from public.event_roles r
    where r.organization_id = org
      and r.profile_id = (select auth.uid())
      and r.role in ('director', 'organizer')
  );
$$;

revoke execute on function
  public.is_org_member(uuid),
  public.is_org_admin(uuid),
  public.has_event_role(uuid, public.event_role[]),
  public.has_area(uuid, public.organizer_area),
  public.is_org_staff(uuid)
from public, anon;

grant execute on function
  public.is_org_member(uuid),
  public.is_org_admin(uuid),
  public.has_event_role(uuid, public.event_role[]),
  public.has_area(uuid, public.organizer_area),
  public.is_org_staff(uuid)
to authenticated;

-- ─── Row Level Security ──────────────────────────────────────────────────────

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.organization_members enable row level security;
alter table public.events enable row level security;
alter table public.event_settings enable row level security;
alter table public.event_roles enable row level security;

-- organizations: members read; admins update. Creation is done by bootstrap SQL.
create policy "members read their organization" on public.organizations
  for select to authenticated using (public.is_org_member(id));
create policy "admins update their organization" on public.organizations
  for update to authenticated using (public.is_org_admin(id)) with check (public.is_org_admin(id));

-- profiles: read and edit your own; staff read profiles in their org.
create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "staff read org profiles" on public.profiles
  for select to authenticated using (
    exists (
      select 1 from public.organization_members m
      where m.profile_id = profiles.id and public.is_org_staff(m.organization_id)
    )
  );
create policy "update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- organization_members: see your own membership; staff see all; admins manage.
create policy "read own membership" on public.organization_members
  for select to authenticated using (profile_id = (select auth.uid()));
create policy "staff read memberships" on public.organization_members
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "admins manage memberships" on public.organization_members
  for all to authenticated
  using (public.is_org_admin(organization_id))
  with check (public.is_org_admin(organization_id));

-- events: members read; admins manage.
create policy "members read events" on public.events
  for select to authenticated using (public.is_org_member(organization_id));
create policy "admins manage events" on public.events
  for all to authenticated
  using (public.is_org_admin(organization_id))
  with check (public.is_org_admin(organization_id));

-- event_settings: anyone with a role in the event reads (needed for check-in);
-- directors and organizers edit.
create policy "event participants read settings" on public.event_settings
  for select to authenticated using (
    public.has_event_role(event_id, array['director', 'organizer', 'treasurer', 'leader', 'driver', 'dancer']::public.event_role[])
    or public.is_org_admin(organization_id)
  );
create policy "staff update settings" on public.event_settings
  for update to authenticated
  using (public.has_event_role(event_id, array['director', 'organizer']::public.event_role[]) or public.is_org_admin(organization_id))
  with check (public.has_event_role(event_id, array['director', 'organizer']::public.event_role[]) or public.is_org_admin(organization_id));

-- event_roles: read your own; staff read the event's; directors and admins manage.
create policy "read own roles" on public.event_roles
  for select to authenticated using (profile_id = (select auth.uid()));
create policy "staff read event roles" on public.event_roles
  for select to authenticated using (
    public.has_event_role(event_id, array['director', 'organizer']::public.event_role[])
  );
create policy "directors manage event roles" on public.event_roles
  for all to authenticated
  using (public.has_event_role(event_id, array['director']::public.event_role[]) or public.is_org_admin(organization_id))
  with check (public.has_event_role(event_id, array['director']::public.event_role[]) or public.is_org_admin(organization_id));
