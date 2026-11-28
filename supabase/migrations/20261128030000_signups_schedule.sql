-- Phase 2: sign-ups and manual schedule. See docs/spec.md §5 "People &
-- sign-ups" / "Schedule", §6 rules 14–20 and §7 Phase 2.
--
-- Simplifications vs the spec (documented there):
--   * A "household" is the parent's profile (households.profile_id), not a
--     separate owner record. Organizers can also add dancers with no household.
--   * Agreement acceptance lives on event_participants (one row per dancer
--     per crawl) instead of a separate agreements table.
--   * Availability rows mean "available"; no row means not available.
--   * Checklists live in event_settings (jsonb by role), like the set list.

-- ── Settings additions ──────────────────────────────────────────────────────
alter table public.event_settings
  add column signups_open boolean not null default false,
  add column agreement_version text not null default '2027-1',
  add column agreement_text text not null default $agreement$
This is a job. You'll go where we send you, with the team we send you with, when we send you.
Be polite and courteous to all staff. Stay out of the way of servers and don't sit at set or busy tables.
Dance at least 2 dances per show. Only dancers who recalled at Nationals or qualified for Worlds may do set dances.
Keep a positive attitude. If you're tired or hungry, it's okay to take a break: clock out and go home to rest.
Appropriate touch and photos: no sitting on laps, piggy-backs or hand "guns". Stand tall and smile in group photos.
Clock in and out at the studio for every shift. Clock out if you leave the crawl for 30+ minutes.
All money raised goes to dancers' dance expenses. Pay is hourly: total raised ÷ total hours worked. Leaders earn time and a half on leader shifts.
Costume rental ($25 dresses, $10 vests) comes out of earnings.
$agreement$,
  add column checklists jsonb not null default $checklists${
    "leader": [
      "Group text set up with your leaders and drivers (share Google Maps location)",
      "Sound system check: speaker charged, music on your device, cables, dongle",
      "Costume check for the whole team",
      "Pack the sound system into the car 10 minutes before leaving",
      "At each venue: check in with the manager, set up, run the show, pass the hat",
      "Sort bills by denomination, all facing the same way",
      "Envelopes back to the studio (a parent can hold them during the run)"
    ],
    "driver": [
      "Seats ready for the number of dancers you said",
      "Snack and water basket in the car",
      "Note miles driven with dancers for the mileage form"
    ],
    "walking": [
      "Wagon packed with water, snacks and the sound system",
      "Drawstring bag for money envelopes",
      "Payment QR codes and business cards/flyers"
    ]
  }$checklists$::jsonb;

-- ── Households & participants (persist across years, like venues) ──────────
create table public.households (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  phone text,
  emergency_name text,
  emergency_phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  household_profile_id uuid references public.households (profile_id) on delete set null,
  first_name text not null check (length(first_name) between 1 and 100),
  last_name text not null check (length(last_name) between 1 and 100),
  is_minor boolean not null default true,
  level text,            -- e.g. Open Champion, Preliminary Champion, Adult Champion
  gender text,           -- free text; used to balance teams
  special_pieces text[] not null default '{}',  -- e.g. {fiddle, set_dance}
  shirt_size text,
  can_lead boolean not null default false,      -- organizer-approved leader
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.participants (household_profile_id);

-- Organizer-only notes (e.g. who must / mustn't share a team). Separate table
-- so families can read their own participant rows without seeing these.
create table public.participant_private_notes (
  participant_id uuid primary key references public.participants (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  notes text,
  updated_at timestamptz not null default now()
);

-- One row per dancer per crawl: they signed up and accepted the agreement.
create table public.event_participants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  agreement_version text,
  agreement_accepted_name text,  -- typed name of the parent (minors) or dancer
  agreement_accepted_by uuid references public.profiles (id) on delete set null,
  agreement_accepted_at timestamptz,
  shirt_signed_out boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, participant_id)
);

-- ── Days & runs ─────────────────────────────────────────────────────────────
create table public.days (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  date date not null,
  kind text not null default 'crawl' check (kind in ('crawl', 'shows')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, date)
);

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  day_id uuid not null references public.days (id) on delete cascade,
  name text not null,             -- Breakfast / Lunch / Dinner / Shows
  starts_at time not null,
  ends_at time,
  published boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.runs (event_id);

-- Presence of a row = the dancer can do that run.
create table public.availability (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (participant_id, run_id)
);
create index on public.availability (run_id);

-- ── Drivers & volunteers ────────────────────────────────────────────────────
create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  name text not null,
  phone text,
  seats integer not null check (seats between 0 and 15),  -- not counting the driver
  run_ids uuid[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.volunteer_signups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  name text not null,
  kind text not null check (kind in ('support_person', 'food', 'first_aid', 'setup')),
  detail text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Kits, teams, members, shows ─────────────────────────────────────────────
create table public.kits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,             -- e.g. "Green kit"
  items text,                     -- free list: speaker, mic, cables, QR sign…
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name)
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  number integer not null check (number between 1 and 20),
  departure_time time,
  kit_id uuid references public.kits (id) on delete set null,
  walking boolean not null default false,
  carries_flooring boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (run_id, number)
);

-- Rule 14 is enforced here too: one team per run per dancer / driver.
create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  participant_id uuid references public.participants (id) on delete cascade,
  driver_id uuid references public.drivers (id) on delete cascade,
  role text not null check (role in ('member', 'leader', 'driver')),
  created_at timestamptz not null default now(),
  check ((participant_id is null) <> (driver_id is null)),
  check ((role = 'driver') = (driver_id is not null)),
  unique (run_id, participant_id),
  unique (run_id, driver_id)
);
create index on public.team_members (team_id);

create table public.shows (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete restrict,
  scheduled_start time not null,
  scheduled_end time,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.shows (team_id);
create index on public.shows (venue_id);

-- updated_at triggers
create trigger set_updated_at before update on public.households for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.participants for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.participant_private_notes for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.event_participants for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.days for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.runs for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.drivers for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.volunteer_signups for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.kits for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.teams for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.shows for each row execute function public.set_updated_at();

-- Only organizers approve leaders: a family edit can't change can_lead.
create or replace function public.guard_participant_can_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_org_area(new.organization_id, 'signups') then
    new.can_lead := case when tg_op = 'UPDATE' then old.can_lead else false end;
  end if;
  return new;
end;
$$;

create trigger guard_can_lead before insert or update on public.participants
  for each row execute function public.guard_participant_can_lead();

-- ── Helpers ─────────────────────────────────────────────────────────────────
create or replace function public.owns_participant(p uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.participants x
    where x.id = p and x.household_profile_id = (select auth.uid())
  );
$$;

-- Sign-ups (or schedule) area for an event, or org admin.
create or replace function public.can_manage_event(evt uuid, area public.organizer_area)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_area(evt, area) or exists (
    select 1 from public.events e where e.id = evt and public.is_org_admin(e.organization_id)
  );
$$;

revoke execute on function public.owns_participant(uuid), public.can_manage_event(uuid, public.organizer_area) from public, anon;
grant execute on function public.owns_participant(uuid), public.can_manage_event(uuid, public.organizer_area) to authenticated;

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.households enable row level security;
alter table public.participants enable row level security;
alter table public.participant_private_notes enable row level security;
alter table public.event_participants enable row level security;
alter table public.days enable row level security;
alter table public.runs enable row level security;
alter table public.availability enable row level security;
alter table public.drivers enable row level security;
alter table public.volunteer_signups enable row level security;
alter table public.kits enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.shows enable row level security;

-- Families need to see open crawls, their days/runs and the sign-up settings.
create policy "signed-in users read open events" on public.events
  for select to authenticated using (status <> 'closed');
create policy "signed-in users read open event settings" on public.event_settings
  for select to authenticated using (
    exists (select 1 from public.events e where e.id = event_id and e.status <> 'closed')
  );

-- households: the parent manages their own; staff read.
create policy "own household" on public.households
  for all to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
create policy "staff read households" on public.households
  for select to authenticated using (public.is_org_staff(organization_id));

-- participants: families manage their own dancers; sign-ups staff manage all.
create policy "families manage own dancers" on public.participants
  for all to authenticated
  using (household_profile_id = (select auth.uid()))
  with check (household_profile_id = (select auth.uid()));
create policy "staff read dancers" on public.participants
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "signups area manages dancers" on public.participants
  for all to authenticated
  using (public.has_org_area(organization_id, 'signups'))
  with check (public.has_org_area(organization_id, 'signups'));

create policy "staff only private notes" on public.participant_private_notes
  for all to authenticated
  using (public.has_org_area(organization_id, 'signups') or public.has_org_area(organization_id, 'schedule'))
  with check (public.has_org_area(organization_id, 'signups') or public.has_org_area(organization_id, 'schedule'));

create policy "families manage own sign-ups" on public.event_participants
  for all to authenticated
  using (public.owns_participant(participant_id))
  with check (public.owns_participant(participant_id));
create policy "staff read sign-ups" on public.event_participants
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "signups area manages sign-ups" on public.event_participants
  for all to authenticated
  using (public.can_manage_event(event_id, 'signups'))
  with check (public.can_manage_event(event_id, 'signups'));

create policy "signed-in users read days" on public.days
  for select to authenticated using (true);
create policy "schedule area manages days" on public.days
  for all to authenticated
  using (public.can_manage_event(event_id, 'schedule'))
  with check (public.can_manage_event(event_id, 'schedule'));

create policy "signed-in users read runs" on public.runs
  for select to authenticated using (true);
create policy "schedule area manages runs" on public.runs
  for all to authenticated
  using (public.can_manage_event(event_id, 'schedule'))
  with check (public.can_manage_event(event_id, 'schedule'));

create policy "families manage own availability" on public.availability
  for all to authenticated
  using (public.owns_participant(participant_id))
  with check (public.owns_participant(participant_id));
create policy "staff read availability" on public.availability
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "signups area manages availability" on public.availability
  for all to authenticated
  using (public.can_manage_event(event_id, 'signups'))
  with check (public.can_manage_event(event_id, 'signups'));

create policy "own driver sign-up" on public.drivers
  for all to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
create policy "staff read drivers" on public.drivers
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "signups area manages drivers" on public.drivers
  for all to authenticated
  using (public.can_manage_event(event_id, 'signups'))
  with check (public.can_manage_event(event_id, 'signups'));

create policy "own volunteer sign-up" on public.volunteer_signups
  for all to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
create policy "staff read volunteers" on public.volunteer_signups
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "signups area manages volunteers" on public.volunteer_signups
  for all to authenticated
  using (public.can_manage_event(event_id, 'signups'))
  with check (public.can_manage_event(event_id, 'signups'));

create policy "staff read kits" on public.kits
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "schedule area manages kits" on public.kits
  for all to authenticated
  using (public.has_org_area(organization_id, 'schedule'))
  with check (public.has_org_area(organization_id, 'schedule'));

create policy "staff read teams" on public.teams
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "schedule area manages teams" on public.teams
  for all to authenticated
  using (public.can_manage_event(event_id, 'schedule'))
  with check (public.can_manage_event(event_id, 'schedule'));

create policy "staff read team members" on public.team_members
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "schedule area manages team members" on public.team_members
  for all to authenticated
  using (exists (select 1 from public.runs r where r.id = run_id and public.can_manage_event(r.event_id, 'schedule')))
  with check (exists (select 1 from public.runs r where r.id = run_id and public.can_manage_event(r.event_id, 'schedule')));

create policy "staff read shows" on public.shows
  for select to authenticated using (public.is_org_staff(organization_id));
create policy "schedule area manages shows" on public.shows
  for all to authenticated
  using (public.can_manage_event(event_id, 'schedule'))
  with check (public.can_manage_event(event_id, 'schedule'));

-- ── Family view of a published schedule ─────────────────────────────────────
-- Families don't read teams directly (that would expose every dancer). This
-- returns only their own dancers' assignments in published runs, with the
-- team's stops and leaders' first names.
create or replace function public.my_schedule(p_event uuid)
returns table (
  participant_id uuid,
  dancer text,
  run_id uuid,
  run_date date,
  run_name text,
  team_number integer,
  role text,
  departure_time time,
  leaders text,
  stops jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.first_name || ' ' || p.last_name,
    r.id,
    d.date,
    r.name,
    t.number,
    tm.role,
    t.departure_time,
    (select string_agg(lp.first_name, ' & ' order by lp.first_name)
       from public.team_members l join public.participants lp on lp.id = l.participant_id
       where l.team_id = t.id and l.role = 'leader'),
    coalesce((select jsonb_agg(jsonb_build_object('time', s.scheduled_start, 'venue', v.name, 'address', v.address)
                               order by s.scheduled_start)
       from public.shows s join public.venues v on v.id = s.venue_id
       where s.team_id = t.id), '[]'::jsonb)
  from public.team_members tm
  join public.participants p on p.id = tm.participant_id
  join public.teams t on t.id = tm.team_id
  join public.runs r on r.id = tm.run_id
  join public.days d on d.id = r.day_id
  where r.event_id = p_event
    and r.published
    and p.household_profile_id = (select auth.uid())
  order by d.date, r.starts_at, p.first_name;
$$;

revoke execute on function public.my_schedule(uuid) from public, anon;
grant execute on function public.my_schedule(uuid) to authenticated;
