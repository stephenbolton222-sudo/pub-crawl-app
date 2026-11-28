-- Phase 1 (part 1): venues, contacts, per-event bookings and show history.
-- See docs/spec.md §5 "Venues & outreach". Venues persist across years.

create type public.venue_kind as enum
  ('pub', 'restaurant', 'diner', 'brewery', 'retirement', 'school', 'media', 'other');

create type public.booking_status as enum
  ('prospect', 'contacted', 'interested', 'confirmed', 'declined', 'ask_around');

-- What happened at a past show, from the accounting sheet.
create type public.show_outcome as enum
  ('performed', 'no_audience', 'free_show', 'cancelled', 'media');

-- Director, or an organizer with this area on any event in the org.
create or replace function public.has_org_area(org uuid, area public.organizer_area)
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
      and (r.role = 'director' or (r.role = 'organizer' and area = any (r.areas)))
  );
$$;

revoke execute on function public.has_org_area(uuid, public.organizer_area) from public, anon;
grant execute on function public.has_org_area(uuid, public.organizer_area) to authenticated;

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  address text,
  lat double precision,
  lng double precision,
  area text,
  kind public.venue_kind not null default 'other',
  needs_flooring boolean not null default false,
  facebook text,
  instagram text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name)
);

create table public.venue_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text,
  role text,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.venue_bookings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  status public.booking_status not null default 'prospect',
  preferred_windows jsonb not null default '[]'::jsonb,
  max_visits integer check (max_visits is null or max_visits >= 0),
  private_show boolean not null default false,
  agreed_payment_cents integer check (agreed_payment_cents is null or agreed_payment_cents >= 0),
  owner_profile_id uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, venue_id)
);

-- Past shows imported from accounting sheets (before the app had a schedule).
-- Organizer-only: per-venue earnings are never shown to families or venues.
create table public.venue_show_history (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  show_date date not null,
  show_time time,
  outcome public.show_outcome not null default 'performed',
  amount_cents integer check (amount_cents is null or amount_cents >= 0),
  note text,
  source text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.venues (organization_id);
create index on public.venue_contacts (venue_id);
create index on public.venue_bookings (venue_id);
create index on public.venue_show_history (venue_id);
create index on public.venue_show_history (event_id);

create trigger set_updated_at before update on public.venues
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.venue_contacts
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.venue_bookings
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.venue_show_history
  for each row execute function public.set_updated_at();

create trigger check_event_org before insert or update on public.venue_bookings
  for each row execute function public.check_event_org();
create trigger check_event_org before insert or update on public.venue_show_history
  for each row execute function public.check_event_org();

alter table public.venues enable row level security;
alter table public.venue_contacts enable row level security;
alter table public.venue_bookings enable row level security;
alter table public.venue_show_history enable row level security;

-- Staff (director/organizers) read venues; the venues area edits them.
create policy "staff read venues" on public.venues
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "venues area manages venues" on public.venues
  for all to authenticated
  using (public.has_org_area(organization_id, 'venues'))
  with check (public.has_org_area(organization_id, 'venues'));

create policy "staff read venue contacts" on public.venue_contacts
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "venues area manages venue contacts" on public.venue_contacts
  for all to authenticated
  using (public.has_org_area(organization_id, 'venues'))
  with check (public.has_org_area(organization_id, 'venues'));

create policy "staff read bookings" on public.venue_bookings
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "venues area manages bookings" on public.venue_bookings
  for all to authenticated
  using (public.has_area(event_id, 'venues') or public.is_org_admin(organization_id))
  with check (public.has_area(event_id, 'venues') or public.is_org_admin(organization_id));

create policy "staff read show history" on public.venue_show_history
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "admins manage show history" on public.venue_show_history
  for all to authenticated
  using (public.is_org_admin(organization_id))
  with check (public.is_org_admin(organization_id));
