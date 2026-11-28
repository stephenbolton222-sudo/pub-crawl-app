-- One-time setup, run in the Supabase dashboard SQL Editor AFTER the first
-- person has signed in once (so their profile exists).
--
-- Creates the organization and the 2027 event, and makes that person the
-- org admin and event director. Edit the three values below first.

do $$
declare
  director_email text := 'you@example.com';      -- the email you signed in with
  event_name     text := 'St. Patrick''s Day Pub Crawl 2027';
  org_name       text := 'Doherty Petri';
  director_id uuid;
  org_id uuid;
  evt_id uuid;
begin
  select id into director_id from public.profiles where lower(email) = lower(director_email);
  if director_id is null then
    raise exception 'No profile for %. Sign in to the app once first.', director_email;
  end if;

  select id into org_id from public.organizations where name = org_name;
  if org_id is null then
    insert into public.organizations (name) values (org_name) returning id into org_id;
  end if;

  insert into public.organization_members (organization_id, profile_id, is_admin)
  values (org_id, director_id, true)
  on conflict (organization_id, profile_id) do update set is_admin = true;

  select id into evt_id from public.events where organization_id = org_id and name = event_name;
  if evt_id is null then
    -- Dates are unconfirmed (spec §10.1); fill them in later.
    insert into public.events (organization_id, name) values (org_id, event_name) returning id into evt_id;
  end if;

  insert into public.event_roles (organization_id, event_id, profile_id, role)
  values (org_id, evt_id, director_id, 'director')
  on conflict (event_id, profile_id, role) do nothing;

  raise notice 'Done: org %, event %, director %', org_id, evt_id, director_email;
end;
$$;
