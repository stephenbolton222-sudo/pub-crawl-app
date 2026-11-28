/**
 * Schedule rules (spec §6 rules 14–20). Pure functions: no database access.
 * Times are "HH:MM" or "HH:MM:SS" strings in the event's local time.
 */

import { RUN_SLOTS, WEEKDAYS, hasWindow, type RunSlotName, type Weekday, type Window } from "./outreach";
import { runSlot } from "./venues";

export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function fromMinutes(total: number): string {
  const m = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "17:45" → "5:45pm" */
export function format12h(time: string | null | undefined): string {
  if (!time) return "";
  const mins = toMinutes(time);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h >= 12 ? "pm" : "am"}`;
}

/** Weekday name of a YYYY-MM-DD date (calendar date, no time zone shifts). */
export function weekdayOf(date: string): Weekday {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return WEEKDAYS[(d + 6) % 7];
}

/** Breakfast/Lunch/Dinner for a run: its name if it says so, else by start time. */
export function slotForRun(name: string, startsAt: string): RunSlotName {
  const named = RUN_SLOTS.find((s) => name.toLowerCase().includes(s.toLowerCase()));
  return named ?? runSlot(startsAt) ?? "Lunch";
}

/**
 * Rule 20: the arrival time shown to dancers for a run is the earliest team
 * departure minus a buffer (or the run start if no teams have times yet).
 */
export function arrivalTime(runStartsAt: string, departures: (string | null)[], bufferMinutes: number): string {
  const times = departures.filter((d): d is string => Boolean(d)).map(toMinutes);
  const earliest = times.length ? Math.min(...times) : toMinutes(runStartsAt);
  return fromMinutes(earliest - bufferMinutes);
}

// ── Validation ──────────────────────────────────────────────────────────────

export interface RunInfo {
  date: string;
  name: string;
  starts_at: string;
}
export interface TeamInfo {
  id: string;
  number: number;
  departure_time: string | null;
  walking: boolean;
  carries_flooring: boolean;
}
export interface MemberInfo {
  team_id: string;
  participant_id: string | null;
  driver_id: string | null;
  role: "member" | "leader" | "driver";
}
export interface PersonInfo {
  id: string;
  name: string;
  can_lead: boolean;
}
export interface DriverInfo {
  id: string;
  name: string;
  seats: number;
}
export interface ShowInfo {
  team_id: string;
  venue_id: string;
  scheduled_start: string;
}
export interface VenueInfo {
  id: string;
  name: string;
  needs_flooring: boolean;
  windows: Window[];
  max_visits: number | null;
}

export interface Issue {
  level: "error" | "warning";
  rule: 14 | 15 | 16 | 17 | 18 | 19;
  team?: number;
  message: string;
}

export interface ValidateInput {
  run: RunInfo;
  teams: TeamInfo[];
  members: MemberInfo[];
  people: PersonInfo[];
  drivers: DriverInfo[];
  shows: ShowInfo[];
  venues: VenueInfo[];
  /** Participant ids signed up as available for this run. */
  available: Set<string>;
  /** Shows per venue across the whole crawl (for max visits). */
  eventVisits: Map<string, number>;
  showMinutes: number;
  travelBufferMinutes: number;
}

/** Rules 14–19 for one run. Errors must be fixed; warnings are judgment calls. */
export function validateRun(input: ValidateInput): Issue[] {
  const issues: Issue[] = [];
  const person = new Map(input.people.map((p) => [p.id, p]));
  const driver = new Map(input.drivers.map((d) => [d.id, d]));
  const venue = new Map(input.venues.map((v) => [v.id, v]));
  const weekday = weekdayOf(input.run.date);
  const slot = slotForRun(input.run.name, input.run.starts_at);

  // Rule 14: on at most one team per run, and only if available.
  const seen = new Map<string, number>();
  for (const m of input.members) {
    if (!m.participant_id) continue;
    const team = input.teams.find((t) => t.id === m.team_id);
    const name = person.get(m.participant_id)?.name ?? "A dancer";
    if (seen.has(m.participant_id)) {
      issues.push({ level: "error", rule: 14, team: team?.number, message: `${name} is on two teams (${seen.get(m.participant_id)} and ${team?.number}).` });
    }
    seen.set(m.participant_id, team?.number ?? 0);
    if (!input.available.has(m.participant_id)) {
      issues.push({ level: "warning", rule: 14, team: team?.number, message: `${name} didn't sign up for this run.` });
    }
  }

  for (const team of [...input.teams].sort((a, b) => a.number - b.number)) {
    const mine = input.members.filter((m) => m.team_id === team.id);
    const dancers = mine.filter((m) => m.role !== "driver");
    const leaders = mine.filter((m) => m.role === "leader");
    const seats = mine.filter((m) => m.role === "driver").reduce((s, m) => s + (driver.get(m.driver_id!)?.seats ?? 0), 0);
    const label = `Team ${team.number}`;

    if (dancers.length === 0) {
      issues.push({ level: "warning", rule: 15, team: team.number, message: `${label} has no dancers yet.` });
    }

    // Rule 15: seats cover dancers unless walking.
    if (!team.walking && dancers.length > 0 && seats < dancers.length) {
      issues.push({
        level: "error",
        rule: 15,
        team: team.number,
        message: seats === 0 ? `${label} has no driver.` : `${label} has ${dancers.length} dancers but only ${seats} seats.`,
      });
    }

    // Rule 16: at least one approved leader, ideally two.
    if (dancers.length > 0 && leaders.length === 0) {
      issues.push({ level: "error", rule: 16, team: team.number, message: `${label} has no leader.` });
    } else if (leaders.length === 1) {
      issues.push({ level: "warning", rule: 16, team: team.number, message: `${label} has one leader; leaders go out in pairs when possible.` });
    }
    for (const l of leaders) {
      const p = person.get(l.participant_id!);
      if (p && !p.can_lead) {
        issues.push({ level: "warning", rule: 16, team: team.number, message: `${p.name} leads ${label} but isn't an approved leader.` });
      }
    }

    // Rule 17: realistic gaps between stops; first stop after departure.
    const stops = input.shows.filter((s) => s.team_id === team.id).sort((a, b) => toMinutes(a.scheduled_start) - toMinutes(b.scheduled_start));
    if (team.departure_time && stops[0] && toMinutes(stops[0].scheduled_start) < toMinutes(team.departure_time)) {
      issues.push({ level: "error", rule: 17, team: team.number, message: `${label}'s first stop is before it leaves the studio.` });
    }
    const minGap = input.showMinutes + input.travelBufferMinutes;
    for (let i = 1; i < stops.length; i++) {
      const gap = toMinutes(stops[i].scheduled_start) - toMinutes(stops[i - 1].scheduled_start);
      if (gap < minGap) {
        const a = venue.get(stops[i - 1].venue_id)?.name ?? "a stop";
        const b = venue.get(stops[i].venue_id)?.name ?? "the next stop";
        issues.push({
          level: "warning",
          rule: 17,
          team: team.number,
          message: `${label}: only ${gap} min from ${a} to ${b} (a show plus travel is about ${minGap}).`,
        });
      }
    }

    for (const s of stops) {
      const v = venue.get(s.venue_id);
      if (!v) continue;
      // Rule 18: flooring.
      if (v.needs_flooring && !team.carries_flooring) {
        issues.push({ level: "error", rule: 18, team: team.number, message: `${v.name} needs flooring but ${label} isn't carrying it.` });
      }
      // Rule 19: preferred windows (only when the venue gave some).
      if (v.windows.length > 0 && !hasWindow(v.windows, weekday, slot)) {
        issues.push({ level: "warning", rule: 19, team: team.number, message: `${v.name} prefers other times than ${weekday} ${slot.toLowerCase()}.` });
      }
    }
  }

  // Rule 19: max visits across the crawl (once per venue, not per team).
  const visitedHere = new Set(input.shows.map((s) => s.venue_id));
  for (const id of visitedHere) {
    const v = venue.get(id);
    const total = input.eventVisits.get(id) ?? 0;
    if (v?.max_visits != null && total > v.max_visits) {
      issues.push({ level: "warning", rule: 19, message: `${v.name} is booked ${total} times this crawl (limit ${v.max_visits}).` });
    }
  }

  return issues;
}

/** Errors first, then warnings, each in team order. */
export function sortIssues(issues: Issue[]): Issue[] {
  return [...issues].sort(
    (a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1) || (a.team ?? 99) - (b.team ?? 99),
  );
}
