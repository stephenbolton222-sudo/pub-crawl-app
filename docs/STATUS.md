# Status

Where the app is, what to try, and what's still open. Newest first.

## Phase 2 draft: sign-ups & manual schedule (branch `phase-2-signups`)

**For families: `/family`** (sign in with email)
1. About you: name, phone, emergency contact.
2. Your dancers: add each dancer (level, under 18, fiddle / set dance,
   shirt size), tick the runs they can do (each run shows "arrive by"),
   accept the participation agreement with a typed name. Change runs or
   withdraw any time.
3. Driving (optional): seats and runs.
4. Volunteering (optional): support person, food/water, first aid, set-up.
5. Once a run is published, "Your schedule" shows their dancer's team,
   departure time, leaders and stops.

**For organizers**
- **Settings**: crawl name and dates, open/close sign-ups, arrival buffer,
  show length, travel time, set list, announcement, agreement text and
  version, leader/driver/walking checklists, sound kits. Defaults come from
  the 2026 handout, leader notes and schedule doc.
- **Schedule**: add crawl days (Breakfast/Lunch/Dinner added for you) or
  shows days; open a run to build teams.
- **Team builder** (`/schedule/<run>`): add teams; add dancers, leaders and
  drivers from dropdowns; add timed stops (venues sorted by past takings
  for that run); set departure, kit, walking and flooring. A problem list
  checks rules 14–19 (availability, seats, leaders in pairs, gaps between
  stops, flooring, venue times / visit limits). Side panel lists who isn't
  placed yet. Publish when ready.
- **Schedule sheet** (`/schedule/<run>/sheet`): printable version of the
  old Schedule doc (arrival time, set list, announcement, team cards with
  stops and addresses, checklists).
- **Sign-ups**: coverage per run (dancers, approved leaders, driver seats),
  dancer list with agreement status, leader approval (saves instantly),
  shirt sign-out, organizer-only notes; drivers; volunteers; add a dancer
  who signed up on paper; remove anyone.

**Checked:** 64 unit tests (14 new for rules 14–20), typecheck, lint,
production build. A rolled-back database test confirmed: a family sees
only their own dancer, can't see teams, can't approve themselves as a
leader, gets the right arrival time, and sees only their own published
schedule.

**Not checked yet:** clicking through the pages signed in (as an organizer
and as a family). Magic-link sign-in for families needs the deployed URL
in Supabase redirect settings.

**Guesses to confirm**
- Standard run times: Breakfast 7:00–11:00, Lunch 11:00–4:00, Dinner
  4:30–9:00 (editable per run).
- Arrive 15 minutes before the earliest team departure; show 15 min;
  10 min travel between stops.
- Levels list: Open Champion, Preliminary Champion, Adult Champion, Other.
- Shirt sizes: Youth M/L, Adult S–XL.
- Agreement wording is drawn from the 2026 parent handout; read it in
  Settings before opening sign-ups.
- Families see leaders' first names and their own team's stops, not the
  full roster.

**Open questions**
- Should families also see the whole published schedule (like the 2026
  doc shared in Viber), or only their own dancer's? Currently only their own.
- 2027 dates (needed before adding days).
- Who gets the `signups` and `schedule` areas.

## Phase 1: venues & outreach (merged to `main`)

- Outreach table (status / organizer save in place), follow-ups due,
  public venue form at `/venue-interest` with review queue, partners,
  thank-yous per crawl year, venue directory with 2025–2026 history and
  addresses, deletes everywhere with a confirm step, DP branding.
- Open: addresses flagged "Address check" in venue notes; 2025-only venues
  have no addresses yet; deploy to Vercel so the public form works.

## Phase 0: foundation (merged to `main`)

Next.js 16 + Supabase, magic-link auth, roles/areas with RLS, tested money
and timesheet math (2026 wage $18.53), CI.
