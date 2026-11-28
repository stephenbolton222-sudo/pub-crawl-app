# DP Pub Crawl App — Product & Technical Spec

Status: Draft v0.1 (Nov 2026)
Owner: Stephen

## 1. Purpose

A web app to run the annual Doherty Petri (DP) St. Patrick's Day pub crawl end
to end: lining up pubs ahead of time, building the multi-day schedule, signing
up dancers, running the day (where every team is, check-ins), and tracking the
money, with summary views across all of it.

Built for DP's crawl first, but every crawl-owned row carries `organization_id`
and `event_id` so a second year (or another school) needs no rewrite.

## 2. Key decisions

| Area | Decision |
|---|---|
| Stack | Next.js (App Router, TypeScript) + Supabase (Postgres, Auth, Row Level Security, Realtime) — same as the Feis app |
| Hosting | Vercel (app) + Supabase cloud (DB). Free tiers while building, paid tiers for crawl season — see §8 |
| UI | Tailwind CSS + shadcn/ui; mobile-first (captains and dancers use phones on the street) |
| Audience | Internal only: organizers, team captains, dancers and their families. No public views |
| Config | Performance length, travel buffer, team size limits, default fees and hour rounding live in per-event `event_settings`, never hard-coded |
| Tenancy | Single crawl now. Every crawl-owned row carries `organization_id` and `event_id` from day one; pubs are reused year to year |
| Payments | Track money in v1 (who owes what, what's been paid); no in-app card payments |

## 3. Users & roles

| Role | Does |
|---|---|
| Organizer (admin) | Manages pubs and bookings, builds timeslots, teams and routes, assigns dancers, records money, approves timesheets, sees every summary |
| Team captain | Runs one team on the day: marks arrivals, performing, done; checks dancers in/out if needed; logs tips or cash collected |
| Dancer / family | Signs up for timeslots, sees their own team and route, checks in and out, sees their own summary at the end |

Roles are scoped per event (a dancer one year can be a captain the next).
Families of minor dancers act on the dancer's behalf through one household login.

## 4. Domain concepts

- **Event (crawl):** one year's crawl, spanning several days around March 17.
- **Pub (venue):** a bar or restaurant DP performs at. Persistent across years,
  with contacts and history (did they book last year, what fee, how it went).
- **Booking:** a pub's participation in one event: outreach status, agreed fee,
  which days/times they want dancers, special notes (stage space, floor, music).
- **Timeslot:** a block of time on a crawl day (e.g. Tue 3/16 5–9 pm). Up to
  4–5 teams run at once in each timeslot.
- **Team:** a group of dancers (plus captain, and possibly musician/driver/
  chaperone) working one timeslot and following one route.
- **Stop (performance):** one team at one pub at a scheduled time. A team's
  ordered stops in a timeslot form its route.
- **Check-in / timesheet:** a dancer's clock-in and clock-out for a team shift.
  Hours roll up into per-dancer totals.
- **Day-of vocabulary (proposed):** a team's status is **"at [pub]"** while
  performing, **"en route"** between stops, and its next stop is **"up next"**.
  Confirm with Stephen (open question 6).

## 5. Data model (Postgres)

All tables: `id uuid pk`, `created_at`, `updated_at`. Crawl-owned tables also
carry `organization_id` for RLS.

**Tenancy & config**
- `organizations` — name, contact.
- `events` — organization_id, name (e.g. "DP Pub Crawl 2027"), start_date,
  end_date, timezone, status (`planning` | `scheduling` | `live` | `closed`).
- `event_settings` — event_id, default_performance_minutes, travel_buffer_minutes,
  min_team_size, max_team_size, default_fee, hours_rounding (`none` | `5min` |
  `15min`), signup_deadline.

**Pre-crawl: pubs & communications**
- `venues` — organization_id, name, address, lat/lng, neighborhood, notes
  (floor, space, parking). Shared across events.
- `venue_contacts` — venue_id, name, role (owner/manager/events), phone, email,
  preferred_channel.
- `bookings` — event_id, venue_id, status (`prospect` | `contacted` |
  `interested` | `confirmed` | `declined` | `cancelled`), agreed_fee,
  fee_basis (`per_stop` | `flat`), requested_windows (jsonb: days/times wanted),
  stops_requested, owner_profile_id (which organizer handles this pub), notes.
- `communications` — booking_id, contact_id, channel (`call` | `email` | `text`
  | `in_person`), direction (`out` | `in`), summary, at, by_profile_id,
  next_follow_up_at. Drives the "follow-ups due" list.

**Schedule**
- `timeslots` — event_id, date, starts_at, ends_at, label.
- `teams` — event_id, timeslot_id, name, captain_profile_id, notes
  (transport, meeting point).
- `stops` — team_id, booking_id, route_order, scheduled_start,
  scheduled_minutes, status (`scheduled` | `en_route` | `performing` | `done` |
  `skipped` | `cancelled`), actual_start, actual_end.
- `stop_events` — stop_id, event (`en_route` | `arrived` | `performing` |
  `done` | `skipped`), at, by_profile_id. Drives live status (like the Feis
  app's `stage_events`).

**People & sign-ups**
- `profiles` — user_id (Supabase auth), name, phone, email.
- `event_roles` — event_id, profile_id, role (`organizer` | `captain` |
  `dancer`).
- `households` — owner profile_id (parent or adult dancer), emergency contact.
- `dancers` — household_id, first_name, last_name, is_minor, level/notes
  (e.g. can do ceili, set dances), shirt_size.
- `signups` — event_id, dancer_id, timeslot_id, availability (`available` |
  `preferred` | `unavailable`), note, submitted_at.
- `team_members` — team_id, dancer_id or profile_id, role (`dancer` |
  `captain` | `musician` | `chaperone` | `driver`).

**Timesheets**
- `check_ins` — team_member_id, check_in_at, check_out_at, method (`self` |
  `captain` | `organizer`), adjusted_by, adjustment_reason, approved_at,
  approved_by. One row per shift; edits keep an audit trail.

**Money**
- `transactions` — event_id, kind (`income` | `expense`), category
  (`performance_fee` | `tips` | `donation` | `transport` | `shirts` | `food` |
  `other`), booking_id (nullable), team_id (nullable), amount, status
  (`expected` | `invoiced` | `paid` | `void`), method (`cash` | `check` |
  `venmo` | `card` | `other`), paid_at, receipt_url, note, recorded_by.
  Each confirmed booking creates an `expected` income row from its fee.

## 6. Core business rules

1. **No double-booking a dancer:** a dancer can be on only one team per
   timeslot, and only in timeslots they marked available (organizer can
   override, with a warning).
2. **No double-booking a pub:** two teams' stops at the same pub can't overlap,
   and a stop must fall inside the pub's requested window.
3. **Travel time:** consecutive stops on a route need at least
   `travel_buffer_minutes` between one stop's end and the next stop's start.
   Flag routes that break it.
4. **Team size:** warn when a team is outside `min_team_size`–`max_team_size`.
   (Minors/chaperone rule: open question 4.)
5. **Booking → money:** confirming a booking with a fee creates an expected
   income per stop (or flat). Fees are "outstanding" until marked paid.
6. **Hours:** shift hours = check_out − check_in, rounded per
   `hours_rounding`. Missing check-outs are flagged for the captain/organizer to
   fix; organizer approval locks a shift.
7. **Privacy:** dancers/families see only their own sign-ups, team, route,
   check-ins and end summary. Organizers see everything. Captains see their own
   team's roster and contact info.
8. **Live updates:** route and status changes on the day push to every phone
   on that team (Supabase Realtime).

Pure, unit-tested functions in `src/lib/` own: conflict checks (rules 1–3),
team-size checks, expected-income generation, hours calculation, and summary
rollups.

## 7. Build phases

**Timeline:** crawl is around March 17, 2027. Pub outreach usually happens
first, so the pubs module ships first; schedule and sign-ups by ~mid-February;
day-of and timesheets tested before the crawl; money can be filled in after.

**Phase 0 — Foundation**
Next.js + Supabase scaffold, magic-link auth, roles, RLS pattern, seed event +
settings, CI (lint, typecheck, tests).

**Phase 1 — Pre-crawl: pubs & communications**
1. Pub directory with contacts and history (import last year's list from a
   spreadsheet).
2. Bookings board per event by status (prospect → confirmed), owner per pub.
3. Communications log and a "follow-ups due" list.
4. Email/text templates (copy to clipboard in v1; sending from the app later).

**Phase 2 — Schedule & dancer sign-ups**
1. Timeslots per day.
2. Dancer sign-up form: availability per timeslot, notes, shirt size.
3. Team builder: drag dancers into teams per timeslot, conflict warnings.
4. Route builder: order a team's stops, auto-fill times from performance length
   and travel buffer, validate rules 1–3.
5. Publish: each dancer/family sees their team, route and meeting point.

**Phase 3 — Day-of & timesheets**
1. Captain view: one tap for en route / arrived / performing / done / skipped;
   works through flaky signal (queue and retry).
2. Organizer dashboard: every team in the current timeslot, where they are,
   who's running late versus schedule.
3. Dancer check-in/out (self, or by captain for the whole team).
4. Timesheet review: fix missing check-outs, approve shifts.

**Phase 4 — Money**
1. Expected income from bookings; mark invoiced/paid.
2. Log tips, donations and expenses (with receipt photo).
3. Outstanding balances by pub.

**Phase 5 — Summaries**
- Event summary: stops performed, pubs, total hours, income vs. expenses, net.
- Per pub: stops, fee, paid/outstanding, notes for next year.
- Per team and per timeslot.
- Per dancer: shifts, hours, stops; dancers/families see their own at the end.
- Export to CSV/Excel.

**Later**
Sending email/SMS from the app, reminders before shifts, map view of routes,
year-over-year comparisons, payout splits if needed (open question 3).

## 8. Environments & hosting

Same pattern as the Feis app:

| Environment | App | Database | Cost |
|---|---|---|---|
| Dev | `npm run dev` on Stephen's machine | Free Supabase cloud project (`pubcrawl-dev`) | $0 |
| Preview | Vercel preview deploy per branch/PR | Same dev project | $0 |
| Production | Vercel, deploys from `main` | Separate Supabase project (`pubcrawl-prod`) | See below |

- Vercel Hobby + Supabase Free while building ($0). Supabase Free pauses after
  1 week idle — fine for dev, not for crawl week.
- Crawl season (sign-ups through crawl week): consider Supabase Pro ($25/mo) to
  avoid pausing and get backups; downgrade after. Verify current pricing first.
- If this and the Feis app share one Supabase org/Vercel team, decide whether
  to share a project (open question 8).
- Secrets live in `.env.local` (git-ignored) and Vercel env vars, never
  committed.

## 9. Non-functional

- Mobile-first, one-handed use on the street; big tap targets on the captain
  view.
- Spotty signal between pubs: captain and check-in actions queue offline and
  sync.
- Minors' data: store only what's needed (name, household contact, shirt size);
  RLS so households see only their own dancers.
- Audit trail on check-in edits and money changes.
- Times stored UTC, shown in the event timezone.

## 10. Open questions

1. How do pubs pay DP today: per stop, flat fee, donation, or a mix? Invoice or
   pay on the night?
2. Rough numbers: how many pubs, days, timeslots per day, dancers?
3. What are timesheet hours used for: fundraising credit, splitting tips or
   fees to dancers' accounts, volunteer tracking, or just a record?
4. Do teams with minors need an adult chaperone or driver? Any minimum adults
   per team?
5. How do dancers get between pubs (walk, parent drivers, van)? Affects travel
   buffer and whether drivers are tracked.
6. Day-of wording: OK with "at [pub]", "en route", "up next"? Anything the
   captains already say?
7. Login for dancers/families: magic link per household, or a simple team code
   / QR at check-in so nobody needs an account?
8. Is there last year's data (pub list, schedule, money spreadsheet) to import?
9. Who else organizes, and should they each own a set of pubs?
