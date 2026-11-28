/**
 * Punch pairing, rounding and weighted hours (spec §7 rules 3–6).
 * Times are UTC epoch milliseconds. Rounding and multiplier come from
 * event_settings and are passed in, never hard-coded.
 */

import type { MilliHours } from "./money";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export interface TimesheetSettings {
  /** Round each punch to the nearest N minutes (2026: 15). */
  roundingMinutes: number;
  /** Pay multiplier for a leader shift where the leader danced (2026: 1.5). */
  leaderMultiplier: number;
}

/** Rule 4: round to the nearest N minutes; an exact half rounds up. */
export function roundPunchTime(timeMs: number, roundingMinutes: number): number {
  if (roundingMinutes <= 0) return timeMs;
  const step = roundingMinutes * MINUTE_MS;
  return Math.floor(timeMs / step + 0.5) * step;
}

export type PunchDirection = "in" | "out";

export interface Punch {
  id: string;
  participantId: string;
  direction: PunchDirection;
  time: number;
}

export interface PairedShift {
  participantId: string;
  inPunch: Punch;
  outPunch: Punch | null;
  flags: ShiftFlag[];
}

export type ShiftFlag = "missing_out" | "orphan_out" | "zero_length";

/**
 * Pairs each participant's punches in time order: in → out is a shift.
 * Rule 3: an in with no matching out is flagged `missing_out` (never paid).
 * An out with no preceding in is returned as `orphan_out` for review.
 */
export function pairPunches(punches: Punch[]): { shifts: PairedShift[]; orphans: Punch[] } {
  const byParticipant = new Map<string, Punch[]>();
  for (const p of punches) {
    const list = byParticipant.get(p.participantId) ?? [];
    list.push(p);
    byParticipant.set(p.participantId, list);
  }

  const shifts: PairedShift[] = [];
  const orphans: Punch[] = [];

  for (const [participantId, list] of byParticipant) {
    list.sort((a, b) => a.time - b.time || (a.direction === "in" ? -1 : 1));
    let open: Punch | null = null;
    for (const p of list) {
      if (p.direction === "in") {
        if (open) shifts.push({ participantId, inPunch: open, outPunch: null, flags: ["missing_out"] });
        open = p;
      } else if (open) {
        shifts.push({ participantId, inPunch: open, outPunch: p, flags: [] });
        open = null;
      } else {
        orphans.push(p);
      }
    }
    if (open) shifts.push({ participantId, inPunch: open, outPunch: null, flags: ["missing_out"] });
  }

  return { shifts, orphans };
}

export interface ShiftHoursInput {
  inTime: number;
  outTime: number | null;
  isLeaderShift: boolean;
  /** Rule 5: assumed true for leaders unless they or an organizer say no. */
  danced: boolean;
}

export interface ShiftHours {
  roundedIn: number;
  roundedOut: number | null;
  hours: MilliHours;
  multiplier: number;
  weightedHours: MilliHours;
  flags: ShiftFlag[];
}

/** Rounded hours and weighted hours for one shift. A missing out pays nothing. */
export function shiftHours(input: ShiftHoursInput, settings: TimesheetSettings): ShiftHours {
  const roundedIn = roundPunchTime(input.inTime, settings.roundingMinutes);
  const multiplier = input.isLeaderShift && input.danced ? settings.leaderMultiplier : 1;

  if (input.outTime === null) {
    return { roundedIn, roundedOut: null, hours: 0, multiplier, weightedHours: 0, flags: ["missing_out"] };
  }

  const roundedOut = roundPunchTime(input.outTime, settings.roundingMinutes);
  const hours = Math.max(0, Math.round(((roundedOut - roundedIn) / HOUR_MS) * 1000));
  const flags: ShiftFlag[] = hours === 0 ? ["zero_length"] : [];
  return {
    roundedIn,
    roundedOut,
    hours,
    multiplier,
    weightedHours: Math.round(hours * multiplier),
    flags,
  };
}

/** Sum of weighted hours across shifts. */
export function totalWeightedHours(shifts: Pick<ShiftHours, "weightedHours">[]): MilliHours {
  return shifts.reduce((sum, s) => sum + s.weightedHours, 0);
}
