# DP Pub Crawl App — Product & Technical Spec

Status: Draft v0.3 (Nov 2026) — rewritten from the 2026 crawl's actual
documents (schedule doc, accounting sheet, timesheet form/data, leader and
parent meeting notes, "Future ideas" doc, and organizer emails).
Owner: Stephen

## 1. Purpose

Replace the pile of Google Docs, Sheets, Forms, SignUp Genius and Viber that
runs the annual Doherty Petri (DP) Lancaster St. Patrick's Day pub crawl with
one internal app covering:

1. **Pre-crawl:** venue outreach, venue availability, dancer/volunteer sign-ups.
2. **Schedule:** runs, teams, drivers, leaders and routes per day.
3. **Day-of:** live status of every team, shows added on the fly, envelopes.
4. **Timesheets:** QR check-in/out at the studio, leader shifts, hours review.
5. **Money:** envelope counts, digital tips, expenses, mileage, wage, payouts.
6. **Summaries:** year-over-year stats, earnings by venue/day/time, per-dancer
   statements.

The crawl is a fundraiser for champion-level dancers' competition costs
(Oireachtas, Nationals, Worlds). It runs **zero-net**: every dollar collected,
minus expenses and mileage, is paid out to participants by hours worked.

### 1.1 Scale (from 2024–2026 final accounting)

| | 2024 | 2025 | 2026 |
|---|---|---|---|
| Shows | 99 (3 days) | 173 (4 days) | 213 (5 days) |
| Total raised | $18,895.85 | $29,826.50 | $35,311.50 |
| Supply expenses | $0.00 | $1,412.18 | $88.56 |
| Mileage | $1,000.00 | $967.11 | $385.70 (incl. $10.70 parking) |
| Venues | 54 | 55 | 66 |
| Performers | 42 | 42 | 40 |
| Hours (weighted) | 1,045.50 | 1,791.625 | 1,879.15 |
| Hourly wage | $17.00 | $15.30 | $18.53 |

2024 and 2025 wages were rounded down by hand (the rule-10 formula gives
$17.11 and $15.31). 2026 is the first year that matches the formula exactly,
so it is the reference for tests.

2026 ran Fri 3/13 – Tue 3/17: three runs a day (Breakfast, Lunch, Dinner),
4 teams per run (occasionally a 5th mini-team of 2 champ dancers), plus
private/community shows (retirement homes, a university, a homeschool group,
York parade, TV spots on WGAL and FOX43 from the studio).

## 2. Key decisions

| Area | Decision |
|---|---|
| Stack | Next.js (App Router, TypeScript) + Supabase (Postgres, Auth, RLS, Realtime) — same as the Feis app |
| Hosting | Vercel + Supabase cloud; free while building, paid during crawl season (§8) |
| UI | Tailwind + shadcn/ui, mobile-first (leaders and drivers on phones in cars) |
| Audience | Internal: organizers, leaders, drivers, dancers/families. Only exception: one public **venue interest page** where venues give general interest and preferred days/times. Venues never pick slots; organizers schedule |
| Check-in | One generic QR code at the studio → choose In or Out → pick your name from a dropdown → location check (within ¼ mile of the studio) → optional note. Outside ¼ mile is allowed only with a note, and the punch is flagged for review. Check-out is always required. Dancers leave from and return to the studio |
| Team & route planning | Manual in v1. Data model stays compatible with an automated planner later (possibly Chris Tonkinson's ShamRoute prototype) |
| Config | Wage rules, leader multiplier, rounding, mileage rate, geofence, set list and announcement live in `event_settings`, never hard-coded |
| Money | Record and reconcile only; no payment processing. Payouts are still paper checks |
| Confidentiality | Total raised and per-venue earnings are organizer-only. Families see only their own dancer's hours and pay. Never shown to venues |
| Tenancy | Single school now; `organization_id` + `event_id` on every row; venues persist year to year |

## 3. Users & roles

| Role | Who (2026) | Does |
|---|---|---|
| Director | Esther (owner/head teacher) | Final say on teams, venues, money; sends family communications |
| Organizer | Heather, Stephen, others (Debra, Sarah in 2026) | Each organizer gets the areas they work on: `venues`, `signups`, `schedule`, `timesheets`, `money`, `followups` (thank-yous/photos). Director has all |
| Treasurer (optional) | Booster club treasurer | Reimbursements, checks, receives the rounding remainder |
| Leader | Open-champ (adults: champ) dancers, 15+ | Runs a team: set-up, announcement, music, passes the hat, envelopes, adds "ask around" shows |
| Driver | Parent volunteers | Drives a team; has a seat count; logs mileage or donates it |
| Dancer / family | ~40 dancers (age 8 to adult) | Signs up, checks in/out, sees own route and final statement |

Roles are per event. A person can be several (an adult dancer can be leader
and driver). Families of minors act through one household login.

## 4. Domain concepts

- **Event:** one year's crawl (several days around March 17).
- **Day / Run:** each day has runs — "Breakfast Run", "Lunch Run", "Dinner
  Run" — or a non-crawl "Shows" day (2026 Monday: rec center, rehearsal).
- **Team:** Team 1–4 (sometimes 5) within a run. Has drivers (with seats),
  1–2 leaders and members. Teams are pre-set for the first run; after that
  they're rebuilt per run from who's available. Each team has a **departure
  time** from the studio.
- **Show (stop):** one team at one venue at a scheduled time. Types: pub/
  restaurant (pass the hat), private/community show (retirement home,
  university — often a flat payment or check, may need **flooring**), media
  (TV), free show. A show can be added on the day by a leader, including
  **"Ask Around"** stops (walk in and ask) from a curated nearby-venues list.
- **Venue:** a place DP performs. Persistent; has contacts, social handles,
  notes ("Yorgo's: weekend evenings only"), whether flooring is needed, and
  earnings history by day/time.
- **Set list:** standard 12–15 min show (Victory, optional pieces, Warriors).
  Some optional pieces need specific dancers (fiddle; set dances only for
  Nationals recallers).
- **Envelope:** hat money from one show goes in its own envelope, counted back
  at the studio, then counted again to confirm.
- **Digital tips:** Venmo, Cash App, Zeffy QR codes; arrive as daily lump sums,
  not per show. Some venues also donate (cash, check, or Venmo days later).
- **Shift:** one check-in → check-out. Can be a **leader shift** (weighted).
- **Day-of vocabulary:** a team is **"at [venue]"** while performing,
  **"en route"** between stops, and its next stop is **"up next"**.

## 5. Data model (Postgres)

All tables: `id uuid pk`, `created_at`, `updated_at`; crawl-owned tables carry
`organization_id` for RLS.

**Tenancy & config**
- `organizations` — name, studio address, studio lat/lng.
- `events` — organization_id, name, start_date, end_date, timezone, status
  (`planning` | `signups` | `scheduling` | `live` | `reconciling` | `closed`),
  hours_review_deadline.
- `event_settings` — event_id, geofence_radius_m (400 ≈ ¼ mi), rounding_minutes (15),
  rounding_mode (`nearest`), leader_multiplier (1.5), arrival_buffer_minutes,
  mileage_rate (set after the fact), wage_rounding (`floor_cent`), set_list
  (jsonb), announcement_template, default_show_minutes, travel_buffer_minutes.

**Venues & outreach**
- `venues` — name, address, lat/lng, area (Downtown Lancaster, Lititz, West
  Reading, York…), kind (`pub` | `restaurant` | `diner` | `brewery` |
  `retirement` | `school` | `media` | `other`), needs_flooring, facebook,
  instagram, notes, active.
- `venue_contacts` — venue_id, name, role, phone, email.
- `venue_bookings` — event_id, venue_id, status (`prospect` | `contacted` |
  `interested` | `confirmed` | `declined` | `ask_around`), preferred_windows
  (jsonb: days/time windows, from the interest page or a call), max_visits
  (e.g. fewer Centerville Diner visits), private_show (bool),
  agreed_payment (nullable, for flat-fee shows), owner_profile_id.
- `venue_interest_submissions` — public page entries: venue name, contact
  name/phone/email, address, preferred days/times (checkboxes), notes,
  submitted_at, matched venue_id/booking_id. Organizers review and link.
- `outreach_partners` — tourism and media contacts (Visit Lancaster, Visit
  West Reading, WGAL, FOX43, LNP), with a comms log like venues.
- `venue_comms` — booking_id, channel, direction, summary, at, by,
  next_follow_up_at.
- `venue_followups` (after the crawl) — booking_id, photo_received,
  posted_to_socials, thank_you_made, thank_you_sent, not_needed, feedback,
  notes.
- `venue_show_history` — past shows imported from accounting records
  (event, venue, date, time, outcome, amount), before the app had a schedule.
- `partner_comms` — comms log for `outreach_partners`, same shape as
  `venue_comms`.

**People & sign-ups**
- `profiles` — user_id, name, phone, email.
- `households` — owner profile, emergency contact.
- `participants` — household_id, first/last name, is_minor, level
  (champ/open champ…), gender, can_lead (derived from leader requirements +
  organizer approval), special_pieces (fiddle, set dance), private_notes
  (organizer-only, e.g. who must/mustn't be on a team).
- `event_roles` — event_id, profile_id/participant_id, role.
- `availability` — event_id, participant_id, run_id, status (`available` |
  `unavailable`), arrival/leave notes. Shown arrival time comes from rule 20.
- `agreements` — event_id, participant_id, version, accepted_by, accepted_at
  (the "this is a job" participation and behavior agreement).
- `drivers` — event_id, profile_id, seats (excluding driver), runs available.
- `volunteer_signups` — event_id, profile_id, kind (`support_person` | `food`
  | `first_aid` | `setup`), detail.

**Schedule**
- `days` — event_id, date, kind (`crawl` | `shows`).
- `runs` — day_id, name, starts_at, ends_at.
- `teams` — run_id, number, departure_time, kit_id, walking (bool, e.g.
  the downtown Lancaster team), carries_flooring, notes.
- `kits` — organization_id, color, items (jsonb: speaker, music device,
  mic, cables, dongles, charger, payment-QR sign, flyers/business cards,
  money bag, first aid kit, wagon). Color-coded per Heather's speaker-kit
  plan; assigned to a team per run.
- `checklists` — per role (leader, driver, walking team): items shown in the
  app before departure and after the run (e.g. costume check, sound check,
  group text, sort bills by denomination facing the same way, envelopes back
  to the studio).
- `team_members` — team_id, participant_id/profile_id, role (`member` |
  `leader` | `driver`).
- `shows` — team_id, venue_id, route_order, scheduled_start,
  scheduled_end, kind, added_on_day (bool), status (`scheduled` | `en_route`
  | `performing` | `done` | `skipped` | `no_audience`), actual times,
  dances_performed.
- `show_events` — show_id, event, at, by (live status trail).
- `show_photos` — show_id, storage path, uploaded_by, is_sign_photo. One
  group photo by the venue sign per show, feeding thank-yous and socials
  (replaces photos in the Viber chat and the shared Drive folder).

**Timesheets**
- `punches` — event_id, participant_id (picked from dropdown), kind (`in` |
  `out`), at (raw), lat, lng, accuracy_m, distance_m, within_geofence,
  location_override (bool), note, device_id, entered_by (`self` |
  `organizer`), leader_claim (bool, at check-in).
- `shifts` — participant_id, in_punch_id, out_punch_id, rounded_in,
  rounded_out, hours, is_leader_shift, leader_did_not_dance (bool,
  default false), work_type (`crawl` | `prep` | `social_media` | `setup`),
  weighted_hours, flags (missing out, overlap, location override), notes.
- `hours_reviews` — event_id, participant_id, sent_at, response
  (`confirmed` | `disputed` | `no_response`), responded_at, note.

**Money**
- `envelopes` — show_id, count_1 (amount, by, at), count_2 (amount, by, at),
  final_amount, note (e.g. "combined with Team 1's"), status.
- `income` — event_id, date, kind (`envelope` | `venmo` | `cashapp` |
  `zeffy` | `venue_donation` | `check` | `flat_fee` | `discrepancy`),
  venue_id/show_id (nullable), amount, note.
- `expenses` — event_id, category (`supplies` | `meals` | `other`),
  description, amount, paid_by, reimbursable, payment_source
  (`booster_card` | `personal`), receipt_url, reimbursed_at. `meals` covers
  to-go food for quick-turnaround teams if budgeted.
- `mileage_logs` — event_id, driver profile_id, miles, parking, choice
  (`donate` | `reimburse` | `not_submitted`), amount, check_number.
- `payouts` — event_id, participant_id, weighted_hours, wage, gross,
  deductions (jsonb: dress/vest rental…), net, method (`check` |
  `school_credit`, credit is a later option), check_number, picked_up_at,
  picked_up_by.
- `remainders` — event_id, amount, paid_to (booster club), at. Left over
  from rounding the wage down.

## 6. Core business rules

**Check-in / timesheets**
1. **Generic QR + location check.** Everyone scans the same studio QR code,
   chooses In or Out, and picks their name from a dropdown. The app reads the
   phone's location once. Within `geofence_radius_m` (default 400 m ≈ ¼ mile)
   of the studio → accepted. Outside, or location denied → the person can
   still punch only by entering a note; the punch is saved with
   `location_override` and flagged for organizer review.
2. **Notes always allowed.** Every check-in and check-out has an optional note
   field (e.g. "left at 8:55, forgot to check out").
3. **Both punches required.** A shift needs an in and an out. A missing out is
   flagged for an organizer to fix; it never pays automatically.
4. **Rounding:** each punch rounds to the nearest 15 minutes (2026 practice).
5. **Leader shifts** pay `leader_multiplier` (1.5×). Leaders are told to dance
   at least 2 dances and usually do, so the app assumes they did. When a
   leader didn't dance, it's recorded (leader answers "Did you dance?" at
   check-out, or an organizer marks it) and the shift pays the regular rate.
6. **Non-dancing work** (prep meetings, studio set-up, social media editing)
   pays the regular rate and is entered by an organizer, not via QR.
7. **Hours review:** each family gets their dancer's shift table to confirm
   by `hours_review_deadline`. No response counts as confirmed. No changes
   after the deadline.
8. **Known gap:** with a name dropdown, anyone can punch for anyone. Every
   punch records the device, and organizers review flags; good enough for v1.

**Money**
9. **Count per venue.** Every show's envelope is counted at the studio,
   twice; mismatches are flagged and the second count is final. Digital tips
   (Venmo, Cash App, Zeffy) are entered as daily totals. Venue donations and
   flat fees are tied to their venue.
10. **Wage formula (2026):**
    `wage = floor_to_cent((total income − mileage − supply expenses) ÷ total
    weighted hours)`.
    2026: (35,311.50 − 385.70 − 88.56) ÷ 1,879.15 = 18.539 → **$18.53**.
11. **Remainder:** what's left after paying everyone at the floored wage goes
    to the booster club (2026: 34,837.24 − 1,879.15 × 18.53 = $16.59, before
    per-check cent rounding). Record it as a `remainders` row.
12. **Payout:** `gross = weighted_hours × wage`; `net = gross − deductions`
    (dress/vest rental, e.g. $25 or $10). Checks: parent/guardian pickup for
    minors.
13. **Mileage** counts only while driving dancers or running crawl errands.
    The rate is set after all logs are in (2026: $0.50/mi, not the IRS rate);
    drivers can donate instead.

**Schedule**
14. A participant is on at most one team per run and only in runs they're
    available for.
15. A team's seats (sum of its drivers' seats) must cover its members and
    leaders, unless it's a walking team.
16. Each team has at least one approved leader; leaders go out in pairs when
    possible (2026 rule).
17. Consecutive shows need travel time between venues; flag impossible
    routes.
18. A show needing flooring must be on a team that carries flooring.
19. Respect venue constraints: preferred windows (e.g. Yorgo's weekend
    evenings only) and `max_visits`.
20. **Sign-up times match departures:** the arrival time shown to dancers for
    a run is the earliest team departure minus a buffer, so nobody arrives
    after their team leaves (a 2026 problem).
21. Show past earnings by venue and time slot while scheduling, so stronger
    teams go to top venues at their best times.

Pure, unit-tested functions in `src/lib/` own: geofence check, punch
pairing and rounding, weighted hours, wage and payout calc, envelope
reconciliation, schedule validation (14–19) and summary rollups. Seed tests
with the 2026 numbers above.

## 7. Build phases

**Timeline:** 2027 dates aren't confirmed yet (the crawl runs around
Wed 3/17/2027). Venue outreach happens first (Jan–Feb), so the venues module
ships first. Sign-ups and the manual schedule are needed by the
parent/leader meetings in early March; check-in by crawl day; money right
after.

**Phase 0 — Foundation**
Scaffold, magic-link auth for organizers, roles with per-area permissions,
RLS, seed 2026 venues, contacts and earnings history, CI.

**Phase 1 — Venues & outreach**
1. Venue directory: imported 2026 venues, contacts, social handles, earnings
   history by day/time, notes and constraints (preferred windows, max visits,
   flooring).
2. Prospect list seeded from the "Future ideas" doc (Turning Point, Miller's
   Ale House, Lucky Peg Cafe, McCleary's and the Marietta taverns, John
   Wright, JB Dawson's, West Reading Motor Club, the Lititz list, etc.).
3. Bookings board by status, organizer owner per venue, comms log,
   follow-ups due.
4. Public venue interest page: venue and contact info, general days/times
   checkboxes, notes. Submissions land in a review queue; organizers
   schedule.
5. Tourism/media partner contacts (Visit Lancaster, Visit West Reading, TV).
6. Thank-you tracking (moved here from Phase 6, Nov 2026): per venue for the
   last crawl, photo received → posted to socials → card made in Canva →
   sent, plus "not needed", feedback and notes. Seeded from the 2026
   Thank You Tracking sheet.

Phase 1 decisions (Nov 2026 draft):
- Venue history covers 2025 (Final Accounting doc) and 2026 (accounting
  sheet). Skipped stops ("did not dance, no clients", "didn't go") are not
  tracked; free shows (community, TV, parade) are, at $0.
- Preferred windows are weekday × run (Breakfast/Lunch/Dinner) checkboxes,
  because crawl dates move each year. Organizers still schedule.
- The public interest form needs no login. It calls a database function
  (`submit_venue_interest`) that files the reply against the next open
  crawl; the public can't read anything back. Honeypot field plus a simple
  flood limit for spam.
- Logging an outbound contact moves a prospect to "contacted"; logging any
  contact closes that venue's earlier open follow-up.
- Attaching a form reply makes the venue "interested" (never downgrades
  "confirmed"), merges its preferred times, saves the contact and logs the
  reply in the venue's comms.
- Venue addresses come from web search (`scripts/data/venue-addresses.json`)
  with a confidence level; uncertain ones are flagged "Address check" in the
  venue notes.

**Phase 2 — Sign-ups & manual schedule**
1. Participant sign-up form (replaces SignUp Genius): availability per run
   with correct arrival times, level, gender, special pieces, shirt sign-out,
   and the participation agreement (it's a job, behavior, appropriate touch,
   photo posture, money goes to dance funds) accepted by a parent for minors.
2. Driver sign-up with seats; volunteer sign-ups (support person to stock
   food and clean, food/water donations, first-aid supplies, set-up).
3. Manual team builder per run with the §6 checks, kit assignment, walking
   team flag. Kept planner-ready (inputs and outputs in tables) for a later
   automated team/route planner, possibly ShamRoute.
4. Published schedule per run (replaces the Schedule doc), with set list,
   announcement (mentions Venmo, Zeffy, Cash App) and role checklists.

Phase 2 decisions (Nov 2026 draft):
- Families sign in with a magic link and use one page (`/family`): about
  you → dancers (runs + agreement) → driving → volunteering. Organizers can
  add dancers who sign up on paper. Sign-ups open/close in Settings.
- A household is the parent's profile (`households.profile_id`); dancers
  persist across years like venues. Agreement acceptance (version, typed
  name, who, when) lives on `event_participants`, one row per dancer per
  crawl, instead of a separate `agreements` table.
- Availability rows mean "available" (no status column). Drivers list
  their runs in `drivers.run_ids`.
- Leader approval (`can_lead`) is organizer-only, enforced by a trigger.
  Private notes live in `participant_private_notes` (organizers only).
- Checklists live in `event_settings.checklists` (leader / driver /
  walking) next to the set list, announcement and agreement text.
- Families never read teams directly: `my_schedule()` returns only their
  dancers' published assignments and `run_arrival_times()` gives rule 20
  arrival times without exposing rosters.
- The team builder uses plain forms (pick a person, pick a role, add a
  stop) instead of drag and drop. Rules 14–19 show as a problem list;
  publishing with problems is allowed but labelled. Rule 21 shows each
  venue's past average for the run's slot in the stop picker.
- Rule 17 uses show length + travel buffer from Settings as the minimum gap
  between stops (no drive-time lookup yet).

**Phase 3 — Check-in & timesheets**
1. QR check-in/out page per §6 rules 1–2.
2. Organizer timesheet view: shifts, flags, edits with reasons, leader
   "didn't dance", manual non-dancing shifts.
3. Per-dancer statements (replaces the 2026 timesheet .xlsx) and the hours
   review flow.

**Phase 4 — Day-of**
Leader view: status taps, add show / ask-around, sign photo per show, money
bag/envelope checklist. Organizer dashboard of all teams in a run. Replaces
most Viber traffic and the photo mess.

**Phase 5 — Money & payouts**
Envelope double-count per venue, daily digital tips, expenses (incl.
meals), mileage, wage calc, remainder to booster club, payouts with
deductions and check numbers, final accounting with the year-over-year
table.

**Phase 6 — Follow-ups & summaries**
Earnings by venue/day/time, infographic stats, Excel export. (Thank-you
tracking moved to Phase 1.)

**Later**
Automated team/route planner; payouts as school credit; per-team payment
QR codes; sending email/text from the app.

## 8. Environments & hosting

Same as the Feis app: Vercel Hobby + Supabase Free while building ($0);
Supabase Pro (~$25/mo) from sign-ups through payouts so the project doesn't
pause; downgrade after. Separate dev and prod projects. Secrets in
`.env.local` and Vercel env vars only.

## 9. Non-functional

- Mobile-first; flaky signal in cars and pubs → leader actions queue offline.
- Location is checked only at punch time; never track people continuously.
- Minors' data: minimum needed; private notes are organizer-only; families
  see only their own.
- Audit trail on every punch edit, envelope count, and payout change.
- Times stored UTC, shown in America/New_York.

## 10. Ideas from 2026 folded in

From Heather's "Future ideas" doc, Chris's email and the organizer threads:

| Idea | Where |
|---|---|
| Venue form with day/time checkboxes | Phase 1 interest page |
| New venues and venue feedback | Phase 1 prospects, venue constraints (rule 19) |
| Visit Lancaster / Visit West Reading | Phase 1 partners |
| Dancer form instead of SignUp Genius, with contract | Phase 2 sign-up + agreements |
| Sign-up times must match departures | Rule 20 |
| Support person, first-aid, food sign-ups | Phase 2 volunteer sign-ups |
| Appropriate touch and photo posture guidance | Agreement text + leader checklist |
| Water/snacks, wagon and money bag for downtown team | Walking team kit + checklist |
| Bills sorted and facing one way | Leader checklist |
| Business cards/flyers; payment QR codes on the hat | Kit items |
| Announce Venmo/Zeffy/Cash App | Announcement template |
| Photo coordination / separate photo channel | Phase 4 sign photo per show |
| Color-coded speaker kits | `kits` |
| To-go food / reimbursable meals | `expenses.category = meals` |
| Scholarships as school credit | Later (payout method) |
| Optimized routes, even team sizes (Chris) | Manual now, planner later |
| Use past earnings to pick times (Stephen) | Rule 21 |

## 11. Open questions

Resolved answers get folded into the sections above and removed here.

1. **2027 dates and runs:** not confirmed yet.
2. **School credit:** Heather suggested paying earnings as a credit at the
   school instead of a check. Decide whether to offer it and what happens to
   unused credit if a dancer quits.
3. **ShamRoute:** Stephen to contact Chris about reusing his planner.
4. **Organizer permissions:** confirm who gets which areas (Esther all;
   Heather venues/follow-ups; Stephen timesheets/money; others TBD) and
   whether the booster club treasurer needs access.
