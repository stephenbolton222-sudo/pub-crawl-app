/** Venue earnings summaries from past shows (spec §7 rule 21). Amounts are cents. */

import type { Cents } from "./money";

export type ShowOutcome = "performed" | "no_audience" | "free_show" | "cancelled" | "media";
export type RunSlot = "Breakfast" | "Lunch" | "Dinner";

export interface PastShow {
  showDate: string; // YYYY-MM-DD
  showTime: string | null; // HH:MM or HH:MM:SS
  outcome: ShowOutcome;
  amountCents: Cents | null;
}

/** Which run a show time falls in: before 11:00 breakfast, before 16:00 lunch, else dinner. */
export function runSlot(time: string | null): RunSlot | null {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  const minutes = h * 60 + (m || 0);
  if (minutes < 11 * 60) return "Breakfast";
  if (minutes < 16 * 60) return "Lunch";
  return "Dinner";
}

export interface SlotSummary {
  slot: RunSlot;
  shows: number;
  totalCents: Cents;
  averageCents: Cents;
}

export interface VenueSummary {
  totalCents: Cents;
  /** Shows where the team danced and passed the hat (or was paid). */
  paidShows: number;
  /** Visits with no money: no audience, free show or media. Cancelled visits are excluded. */
  unpaidShows: number;
  averageCents: Cents;
  bestSlot: SlotSummary | null;
  bySlot: SlotSummary[];
}

const SLOTS: RunSlot[] = ["Breakfast", "Lunch", "Dinner"];

export function summarizeVenue(shows: PastShow[]): VenueSummary {
  const visits = shows.filter((s) => s.outcome !== "cancelled");
  const paid = visits.filter((s) => (s.amountCents ?? 0) > 0);
  const totalCents = paid.reduce((sum, s) => sum + (s.amountCents ?? 0), 0);

  const bySlot = SLOTS.map((slot) => {
    const inSlot = paid.filter((s) => runSlot(s.showTime) === slot);
    const total = inSlot.reduce((sum, s) => sum + (s.amountCents ?? 0), 0);
    return {
      slot,
      shows: inSlot.length,
      totalCents: total,
      averageCents: inSlot.length ? Math.round(total / inSlot.length) : 0,
    };
  }).filter((s) => s.shows > 0);

  const bestSlot = bySlot.reduce<SlotSummary | null>(
    (best, s) => (!best || s.averageCents > best.averageCents ? s : best),
    null,
  );

  return {
    totalCents,
    paidShows: paid.length,
    unpaidShows: visits.length - paid.length,
    averageCents: paid.length ? Math.round(totalCents / paid.length) : 0,
    bestSlot,
    bySlot,
  };
}
