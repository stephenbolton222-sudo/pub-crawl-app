-- Phase 1 (part 2): outreach comms, partners, public interest form, thank-you follow-ups.
-- See docs/spec.md §5 "Venues & outreach" and §8 Phase 1.

create type public.comm_channel as enum ('call', 'email', 'in_person', 'text', 'social', 'other');
create type public.comm_direction as enum ('outbound', 'inbound');
create type public.partner_kind as enum ('tourism', 'media', 'community', 'other');
create type public.submission_status as enum ('new', 'linked', 'dismissed');

-- ── Venue comms log (per booking, i.e. per venue per crawl year) ────────────
create table public.venue_comms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  booking_id uuid not null references public.venue_bookings (id) on delete cascade,
  channel public.comm_channel not null default 'call',
  direction public.comm_direction not null default 'outbound',
  summary text not null check (length(summary) between 1 and 4000),
  happened_at timestamptz not null default now(),
  by_profile_id uuid references public.profiles (id) on delete set null default auth.uid(),
  next_follow_up_at date,
  follow_up_done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.venue_comms (booking_id);
create index on public.venue_comms (next_follow_up_at) where not follow_up_done;

-- ── Tourism / media partners and their comms ────────────────────────────────
create table public.outreach_partners (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  kind public.partner_kind not null default 'other',
  contact_name text,
  email text,
  phone text,
  website text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name)
);

create table public.partner_comms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  partner_id uuid not null references public.outreach_partners (id) on delete cascade,
  channel public.comm_channel not null default 'email',
  direction public.comm_direction not null default 'outbound',
  summary text not null check (length(summary) between 1 and 4000),
  happened_at timestamptz not null default now(),
  by_profile_id uuid references public.profiles (id) on delete set null default auth.uid(),
  next_follow_up_at date,
  follow_up_done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.partner_comms (partner_id);

-- ── Public venue interest form submissions ──────────────────────────────────
create table public.venue_interest_submissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  venue_name text not null check (length(venue_name) between 1 and 200),
  contact_name text check (length(contact_name) <= 200),
  contact_email text check (length(contact_email) <= 200),
  contact_phone text check (length(contact_phone) <= 50),
  address text check (length(address) <= 300),
  -- e.g. [{"day":"2027-03-13","slots":["Breakfast","Dinner"]}] or [{"day":"any","slots":["Lunch"]}]
  preferred_windows jsonb not null default '[]'::jsonb,
  notes text check (length(notes) <= 2000),
  status public.submission_status not null default 'new',
  venue_id uuid references public.venues (id) on delete set null,
  booking_id uuid references public.venue_bookings (id) on delete set null,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.venue_interest_submissions (event_id, status);

-- ── After-crawl thank-you / photo follow-ups (per booking) ──────────────────
create table public.venue_followups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  booking_id uuid not null unique references public.venue_bookings (id) on delete cascade,
  photo_received boolean not null default false,
  posted_to_socials boolean not null default false,
  thank_you_made boolean not null default false,
  thank_you_sent boolean not null default false,
  not_needed boolean not null default false,
  feedback text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at triggers
create trigger set_updated_at before update on public.venue_comms for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.outreach_partners for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.partner_comms for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.venue_interest_submissions for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.venue_followups for each row execute function public.set_updated_at();

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.venue_comms enable row level security;
alter table public.outreach_partners enable row level security;
alter table public.partner_comms enable row level security;
alter table public.venue_interest_submissions enable row level security;
alter table public.venue_followups enable row level security;

create policy "staff read venue comms" on public.venue_comms
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "venues area manages venue comms" on public.venue_comms
  for all to authenticated
  using (public.has_org_area(organization_id, 'venues'))
  with check (public.has_org_area(organization_id, 'venues'));

create policy "staff read partners" on public.outreach_partners
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "venues area manages partners" on public.outreach_partners
  for all to authenticated
  using (public.has_org_area(organization_id, 'venues'))
  with check (public.has_org_area(organization_id, 'venues'));

create policy "staff read partner comms" on public.partner_comms
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "venues area manages partner comms" on public.partner_comms
  for all to authenticated
  using (public.has_org_area(organization_id, 'venues'))
  with check (public.has_org_area(organization_id, 'venues'));

create policy "staff read submissions" on public.venue_interest_submissions
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "venues area reviews submissions" on public.venue_interest_submissions
  for update to authenticated
  using (public.has_org_area(organization_id, 'venues'))
  with check (public.has_org_area(organization_id, 'venues'));
create policy "venues area deletes submissions" on public.venue_interest_submissions
  for delete to authenticated using (public.has_org_area(organization_id, 'venues'));
-- No insert policy: the public form inserts only through submit_venue_interest().

create policy "staff read followups" on public.venue_followups
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "followups or venues area manage followups" on public.venue_followups
  for all to authenticated
  using (public.has_org_area(organization_id, 'followups') or public.has_org_area(organization_id, 'venues'))
  with check (public.has_org_area(organization_id, 'followups') or public.has_org_area(organization_id, 'venues'));

-- ── Public submission entry point ───────────────────────────────────────────
-- Venues never sign in. The form calls this function with the anon key; it
-- files the entry against the organization's next open crawl and returns only
-- success/failure (no data is readable by the public).
create or replace function public.submit_venue_interest(
  p_venue_name text,
  p_contact_name text,
  p_contact_email text,
  p_contact_phone text,
  p_address text,
  p_preferred_windows jsonb,
  p_notes text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  evt record;
begin
  if coalesce(trim(p_venue_name), '') = '' then
    raise exception 'Venue name is required';
  end if;
  if coalesce(trim(p_contact_email), '') = '' and coalesce(trim(p_contact_phone), '') = '' then
    raise exception 'An email or phone number is required';
  end if;
  if jsonb_typeof(coalesce(p_preferred_windows, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_preferred_windows, '[]'::jsonb)) > 50 then
    raise exception 'Invalid availability';
  end if;

  -- Single school for now: the earliest crawl that isn't closed.
  select e.id, e.organization_id into evt
  from public.events e
  where e.status <> 'closed'
  order by e.starts_on nulls last, e.created_at
  limit 1;
  if evt.id is null then
    raise exception 'Not accepting submissions right now';
  end if;

  -- Crude flood guard: at most 20 submissions in 10 minutes overall.
  if (select count(*) from public.venue_interest_submissions
      where submitted_at > now() - interval '10 minutes') >= 20 then
    raise exception 'Please try again in a few minutes';
  end if;

  insert into public.venue_interest_submissions
    (organization_id, event_id, venue_name, contact_name, contact_email, contact_phone,
     address, preferred_windows, notes)
  values
    (evt.organization_id, evt.id, left(trim(p_venue_name), 200), left(trim(p_contact_name), 200),
     left(trim(p_contact_email), 200), left(trim(p_contact_phone), 50), left(trim(p_address), 300),
     coalesce(p_preferred_windows, '[]'::jsonb), left(trim(p_notes), 2000));
  return true;
end;
$$;

revoke execute on function public.submit_venue_interest(text, text, text, text, text, jsonb, text) from public;
grant execute on function public.submit_venue_interest(text, text, text, text, text, jsonb, text) to anon, authenticated;
