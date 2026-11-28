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
- Wage rules, leader multiplier, rounding, mileage rate, geofence radius, set
  list and travel buffer come from `event_settings`. Never hard-code them.
- Every crawl-owned table carries `organization_id` (and `event_id` where
  relevant) and has RLS enabled. Pubs (`venues`) persist across years.
- Internal app only, except a public venue availability form. Dancers/families
  see only their own data.
- Schema changes go through Supabase migrations in `supabase/migrations/`.
- Business logic (geofence, punch rounding, weighted hours, wage/payouts,
  envelope reconciliation, schedule checks, summaries) lives in pure, unit-tested functions in `src/lib/`, not in
  components.
- Vocabulary: day → runs (Breakfast/Lunch/Dinner) → teams → shows at venues.
  Day-of status: "at [venue]" = performing, "en route" = between stops,
  "up next" = the team's next show.
- Keep commits small, one feature per branch/PR.

- Money and hours math must reproduce the 2026 numbers in `docs/spec.md` §6
  (wage $18.53). Seed tests with them.
- Total raised and per-venue earnings are organizer-only; never expose them
  to families or venues.
- Location is read only at check-in/out time, never tracked continuously.

## Working in this repo
- Next.js 16 differs from older versions (Proxy instead of Middleware, Cache
  Components on). Read `node_modules/next/dist/docs/` before using a Next API.
  Pages that read the session must render it inside `<Suspense>`.
- Money is integer cents; hours are integer milli-hours (see `src/lib/money.ts`).
- Run tests with `npm test` (Windows drive-letter fix in `scripts/vitest.mjs`).
- Typecheck with `npm run typecheck` (generates `PageProps`/`LayoutProps`).
- After a Server Action mutates data, call `refresh()` from `next/cache`
  (or `redirect()`); forms use `ActionForm` in `src/components/action-form.tsx`.
- `docs/data/` holds the real 2025/2026 records (names of minors, pay,
  contacts). It is git-ignored; never commit it or anything generated from it.
  `node scripts/seed-venues.mjs` builds `docs/data/generated/seed-venues.sql`.
- `supabase db push` / `db query` need `--remote` (the CLI defaults to local).

- Organizer pages live in `src/app/(staff)/` (shared header in its layout);
  public pages (`/login`, `/venue-interest`) and the family page (`/family`)
  sit outside it.
- Keep the UI simple: people here are used to spreadsheets. Prefer tables,
  dropdowns that save in place, and tucking rarely-used fields into
  `<details>`. Every delete goes through `ConfirmButton`.

## Current phase
Phases 0–2 merged to `main`. Phase 2 (family sign-ups, drivers/volunteers,
team builder, schedule sheets, settings) still needs a signed-in click-through.
See `docs/STATUS.md` for what's done and what to check. Then: 3 check-in &
timesheets, 4 day-of, 5 money, 6 summaries. See `docs/spec.md` §7.
