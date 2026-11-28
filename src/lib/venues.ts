/** Venue earnings summaries from past shows (spec §7 rule 21). Amounts are cents. */

import type { Cents } from "./money";

/**
 * performed: danced (paid, or $0 like a parade with no prize)
 * free_show / media: danced for free by arrangement
 * no_audience: team arrived but skipped dancing (no clients)
 * cancelled: team never went
 */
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

export const isSkipped = (s: Pick<PastShow, "outcome">) =>
  s.outcome === "no_audience" || s.outcome === "cancelled";

export interface SlotSummary {
  slot: RunSlot;
  shows: number;
  totalCents: Cents;
  averageCents: Cents;
}

export interface VenueSummary {
  totalCents: Cents;
  /** Shows the team actually danced, paid or not. */
  shows: number;
  /** Of those, how many brought in money. */
  paidShows: number;
  /** Stops on the schedule that were skipped (no audience, or never went). */
  skipped: number;
  /** Average takings per show danced. */
  averageCents: Cents;
  bestSlot: SlotSummary | null;
  bySlot: SlotSummary[];
}

const SLOTS: RunSlot[] = ["Breakfast", "Lunch", "Dinner"];

export function summarizeVenue(shows: PastShow[]): VenueSummary {
  const danced = shows.filter((s) => !isSkipped(s));
  const paid = danced.filter((s) => (s.amountCents ?? 0) > 0);
  const totalCents = paid.reduce((sum, s) => sum + (s.amountCents ?? 0), 0);

  const bySlot = SLOTS.map((slot) => {
    const inSlot = danced.filter((s) => runSlot(s.showTime) === slot);
    const total = inSlot.reduce((sum, s) => sum + (s.amountCents ?? 0), 0);
    return {
      slot,
      shows: inSlot.length,
      totalCents: total,
      averageCents: inSlot.length ? Math.round(total / inSlot.length) : 0,
    };
  }).filter((s) => s.shows > 0 && s.totalCents > 0);

  const bestSlot = bySlot.reduce<SlotSummary | null>(
    (best, s) => (!best || s.averageCents > best.averageCents ? s : best),
    null,
  );

  return {
    totalCents,
    shows: danced.length,
    paidShows: paid.length,
    skipped: shows.length - danced.length,
    averageCents: danced.length ? Math.round(totalCents / danced.length) : 0,
    bestSlot,
    bySlot,
  };
}
