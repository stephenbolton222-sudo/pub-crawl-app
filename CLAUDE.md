# DP Pub Crawl App

Web app to run the annual Doherty Petri St. Patrick's Day pub crawl: pub
outreach and communications, multi-day schedule (timeslots, teams, routes),
dancer sign-ups, day-of status and check-in timesheets, money tracking, and
summary views.

**Read `docs/spec.md` before starting any feature.** It holds the data model,
business rules and build phases. Update it when a decision changes.

## Stack
- Next.js (App Router, TypeScript, strict mode)
- Supabase: Postgres, Auth, Row Level Security, Realtime
- Tailwind CSS + shadcn/ui, mobile-first
- Hosting later: Vercel + Supabase cloud

## Rules of the road
- Performance length, travel buffer, team size limits, default fees and hour
  rounding come from `event_settings`. Never hard-code them in app logic.
- Every crawl-owned table carries `organization_id` (and `event_id` where
  relevant) and has RLS enabled. Pubs (`venues`) persist across years.
- Internal app only: no public views. Dancers/families see only their own data.
- Schema changes go through Supabase migrations in `supabase/migrations/`.
- Business logic (conflict checks, travel time, hours, expected income,
  summaries) lives in pure, unit-tested functions in `src/lib/`, not in
  components.
- Day-of terminology (proposed): "at [pub]" = performing now, "en route" =
  between stops, "up next" = the team's next stop.
- Keep commits small, one feature per branch/PR.

## Current phase
Phase 0 — Foundation (not started). Phase 1 = pubs & communications, since
outreach comes first. See `docs/spec.md` §7.
