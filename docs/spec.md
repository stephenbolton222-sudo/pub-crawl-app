# DP Pub Crawl App — Product & Technical Spec

Status: Draft v0.2 (Nov 2026) — rewritten from the 2026 crawl's actual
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
| Audience | Internal: organizers, leaders, drivers, dancers/families. Only exception: a small public **venue availability form** (§7 Phase 1) |
| Check-in | One generic QR code posted at the studio. Check-in and check-out both required, and only allowed when the phone's location is at/near the studio (geofence) |
| Config | Wage rules, leader multiplier, rounding, mileage rate, geofence, set list and announcement live in `event_settings`, never hard-coded |
| Money | Record and reconcile only; no payment processing. Payouts are still paper checks |
| Confidentiality | Total raised and per-venue earnings are organizer-only. Families see only their own dancer's hours and pay. Never shown to venues |
| Tenancy | Single school now; `organization_id` + `event_id` on every row; venues persist year to year |

## 3. Users & roles

| Role | Who (2026) | Does |
|---|---|---|
| Director | Esther (owner/head teacher) | Final say on teams, venues, money; sends family communications |
| Organizer | Heather, Debra, Sarah, Stephen | Venue outreach, drivers, sign-ups, scheduling, accounting, thank-yous |
| Treasurer | Booster club treasurer | Reimbursements, checks (read access to money) |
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
- `event_settings` — event_id, geofence_radius_m, rounding_minutes (15),
  rounding_mode (`nearest`), leader_multiplier (1.5), leader_min_dances (2),
  mileage_rate (set after the fact), wage_rounding (`floor_cent`), set_list
  (jsonb), announcement_template, default_show_minutes, travel_buffer_minutes.

**Venues & outreach**
- `venues` — name, address, lat/lng, area (Downtown Lancaster, Lititz, West
  Reading, York…), kind (`pub` | `restaurant` | `diner` | `brewery` |
  `retirement` | `school` | `media` | `other`), needs_flooring, facebook,
  instagram, notes, active.
- `venue_contacts` — venue_id, name, role, phone, email.
- `venue_bookings` — event_id, venue_id, status (`prospect` | `contacted` |
  `confirmed` | `declined` | `ask_around`), availability (jsonb: days/time
  windows, from the venue form or a call), visits_wanted, private_show
  (bool), agreed_payment (nullable, for flat-fee shows), owner_profile_id.
- `venue_comms` — booking_id, channel, direction, summary, at, by,
  next_follow_up_at.
- `venue_followups` (after the crawl) — booking_id, photo_received,
  posted_to_socials, thank_you_made, thank_you_sent, feedback.

**People & sign-ups**
- `profiles` — user_id, name, phone, email.
- `households` — owner profile, emergency contact.
- `participants` — household_id, first/last name, is_minor, level
  (champ/open champ…), gender, can_lead (derived from leader requirements +
  organizer approval), special_pieces (fiddle, set dance), private_notes
  (organizer-only, e.g. who must/mustn't be on a team).
- `event_roles` — event_id, profile_id/participant_id, role.
- `availability` — event_id, participant_id, run_id, status (`available` |
  `unavailable`), arrival/leave notes.
- `agreements` — event_id, participant_id, version, accepted_by, accepted_at
  (the "this is a job" participation and behavior agreement).
- `drivers` — event_id, profile_id, seats (excluding driver), runs available.
- `volunteer_signups` — event_id, profile_id, kind (`support_person` | `food`
  | `first_aid` | `setup`), detail.

**Schedule**
- `days` — event_id, date, kind (`crawl` | `shows`).
- `runs` — day_id, name, starts_at, ends_at.
- `teams` — run_id, number, departure_time, color (matches a speaker kit),
  notes.
- `team_members` — team_id, participant_id/profile_id, role (`member` |
  `leader` | `driver`).
- `shows` — team_id, venue_id, route_order, scheduled_start,
  scheduled_end, kind, added_on_day (bool), status (`scheduled` | `en_route`
  | `performing` | `done` | `skipped` | `no_audience`), actual times,
  dances_performed.
- `show_events` — show_id, event, at, by (live status trail).

**Timesheets**
- `punches` — event_id, participant_id, kind (`in` | `out`), at (raw), lat,
  lng, accuracy_m, within_geofence, device_id, entered_by (`self` |
  `organizer`), leader_claim (bool, at check-in), comment.
- `shifts` — participant_id, in_punch_id, out_punch_id, rounded_in,
  rounded_out, hours, is_leader_shift, leader_danced_min (confirmed by
  organizer), work_type (`crawl` | `prep` | `social_media` | `setup`),
  weighted_hours, flags (missing out, overlap, outside geofence), notes.
- `hours_reviews` — event_id, participant_id, sent_at, response
  (`confirmed` | `disputed` | `no_response`), responded_at, note.

**Money**
- `envelopes` — show_id, count_1 (amount, by, at), count_2 (amount, by, at),
  final_amount, note (e.g. "combined with Team 1's"), status.
- `income` — event_id, date, kind (`envelope` | `venmo` | `cashapp` |
  `zeffy` | `venue_donation` | `check` | `flat_fee` | `discrepancy`),
  venue_id/show_id (nullable), amount, note.
- `expenses` — event_id, description, amount, paid_by, reimbursable,
  payment_source (`booster_card` | `personal`), receipt_url, reimbursed_at.
- `mileage_logs` — event_id, driver profile_id, miles, parking, choice
  (`donate` | `reimburse` | `not_submitted`), amount, check_number.
- `payouts` — event_id, participant_id, weighted_hours, wage, gross,
  deductions (jsonb: dress/vest rental…), net, check_number, picked_up_at,
  picked_up_by.

## 6. Core business rules

**Check-in / timesheets**
1. **Generic QR + geofence.** Everyone scans the same studio QR code. The app
   identifies who's punching, gets the phone's location, and accepts the punch
   only if it's within `geofence_radius_m` of the studio. Outside the
   geofence → rejected with "You need to be at the studio to check in/out."
2. **Both punches required.** A shift needs an in and an out. A missing out is
   flagged for an organizer to fix; it never pays automatically.
3. **Rounding:** each punch rounds to the nearest 15 minutes (2026 practice).
4. **Leader shifts** pay `leader_multiplier` (1.5×) only if the leader danced
   at least `leader_min_dances` (2) dances. Leading without dancing pays the
   regular rate.
5. **Non-dancing work** (prep meetings, studio set-up, social media editing)
   pays the regular rate and is entered by an organizer, not via QR.
6. **Hours review:** each family gets their dancer's shift table to confirm
   by `hours_review_deadline`. No response counts as confirmed. No changes
   after the deadline.

**Money**
7. **Envelope double count:** every envelope gets two counts; mismatches are
   flagged. The second count is the final amount.
8. **Wage formula (2026):**
   `wage = floor_to_cent((total income − mileage − supply expenses) ÷ total
   weighted hours)`.
   2026: (35,311.50 − 385.70 − 88.56) ÷ 1,879.15 = 18.539 → **$18.53**.
9. **Payout:** `gross = weighted_hours × wage`; `net = gross − deductions`
   (dress/vest rental, e.g. $25 or $10). Checks: parent/guardian pickup for
   minors.
10. **Mileage** counts only while driving dancers or running crawl errands.
    The rate is set after all logs are in (2026: $0.50/mi, not the IRS rate);
    drivers can donate instead.

**Schedule**
11. A participant is on at most one team per run and only in runs they're
    available for.
12. A team's seats (sum of its drivers' seats) must cover its members and
    leaders.
13. Each team has at least one approved leader; leaders go out in pairs when
    possible (2026 rule).
14. Consecutive shows need travel time between venues; flag impossible
    routes.
15. A show needing flooring must be on a team that carries flooring.
16. Higher-earning venues (from history) should get stronger teams and
    their best time slots.

Pure, unit-tested functions in `src/lib/` own: geofence check, punch
pairing and rounding, weighted hours, wage and payout calc, envelope
reconciliation, schedule validation (11–15) and summary rollups. Seed tests
with the 2026 numbers above.

## 7. Build phases

**Timeline:** the crawl runs around Wed 3/17/2027. Venue outreach in
Jan–Feb; dancer sign-ups and the parent/leader meetings in early March.
Timesheets + money are the most painful today, so they ship first.

**Phase 0 — Foundation**
Scaffold, magic-link auth for organizers, roles, RLS, seed 2026 venues and
event settings, CI.

**Phase 1 — Timesheets & check-in (highest value)**
1. Participant roster (import 2026 list).
2. QR check-in/out page: pick name (household device remembers its people),
   location check, punch. Leader toggle at check-in.
3. Organizer timesheet view: shifts, flags (missing out, outside geofence,
   overlaps), edits with reasons, manual non-dancing shifts.
4. Per-dancer statements (replaces the 2026 timesheet .xlsx) and the hours
   review flow.

**Phase 2 — Money & payouts**
Envelope double-count entry, digital tip entries, expenses, mileage, wage
calc, payouts with deductions and check numbers, final accounting report
with the year-over-year table.

**Phase 3 — Venues & outreach**
Venue directory (import 2026 venues, earnings history, social handles),
bookings board, comms log and follow-ups, public venue availability form,
post-crawl thank-you tracking.

**Phase 4 — Sign-ups & schedule**
Participant sign-up with availability per run, level, gender, special
pieces, agreement acceptance (replaces SignUp Genius). Driver and volunteer
sign-ups. Team and route builder with the rule checks in §6, then
auto-suggest teams/routes (geographic grouping, historical earnings).
Published schedule per run (replaces the Schedule doc).

**Phase 5 — Day-of**
Leader view: status taps, add show / ask-around, dances performed, envelope
started. Organizer dashboard of all teams in a run. Replaces most of the
Viber traffic.

**Phase 6 — Summaries & polish**
Earnings by venue/day/time, infographic stats, export to Excel, photo per
show for thank-yous and socials.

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

## 10. Open questions

Resolved answers get folded into the sections above and removed here.

1. **ShamRoute:** Chris Tonkinson built a route/team prototype after the 2026
   crawl and proposed joining up with Stephen and Mike Ensslen (donation
   data). Join forces, reuse his work, or build separately?
2. **Who punches:** how does someone identify themselves after scanning the
   generic QR — pick name + PIN, household login, or a remembered device?
   Can a parent check in several kids at once?
3. **Check-out away from the studio:** downtown walking teams and dancers
   picked up from a venue may never come back to the studio. Studio-only
   check-out, or an organizer override / second geofence?
4. **Geofence:** radius (e.g. 150 m to cover the parking lot) and what
   happens when location is denied or inaccurate.
5. **Leader 1.5×:** who confirms "danced 2+ dances" — the leader per show, or
   an organizer after the fact?
6. **Wage remainder:** flooring the wage leaves a few dollars unpaid (2026:
   ~$16.59). Where does it go?
7. **Deductions:** are dress/vest rental ($25/$10) the only deductions? Should
   the "scholarship paid as school credit" idea be in scope?
8. **Digital tips per venue:** keep daily Venmo/Cash App/Zeffy lump sums, or
   try per-team QR codes so tips can be attributed to venues?
9. **Venue form:** OK to have one public page for venues to pick days/times,
   given everything else is internal?
10. **Ownership:** does Esther want to run this herself, or keep sending
    changes to an organizer? Does the booster club treasurer need access?
11. **2027 dates and runs:** which days (2026 was Fri–Tue)?
