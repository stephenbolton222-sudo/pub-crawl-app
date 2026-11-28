/** Envelope double-count reconciliation (spec §7 rule 9). Amounts are cents. */

import type { Cents } from "./money";

export type EnvelopeStatus = "uncounted" | "awaiting_second_count" | "matched" | "mismatch_resolved";

export interface EnvelopeCounts {
  firstCount: Cents | null;
  secondCount: Cents | null;
}

export interface Reconciliation {
  status: EnvelopeStatus;
  /** The amount that counts toward income; the second count wins a mismatch. */
  finalAmount: Cents | null;
  flagged: boolean;
  difference: Cents;
}

export function reconcileEnvelope({ firstCount, secondCount }: EnvelopeCounts): Reconciliation {
  if (firstCount === null) {
    return { status: "uncounted", finalAmount: null, flagged: false, difference: 0 };
  }
  if (secondCount === null) {
    return { status: "awaiting_second_count", finalAmount: null, flagged: false, difference: 0 };
  }
  const difference = secondCount - firstCount;
  if (difference === 0) {
    return { status: "matched", finalAmount: secondCount, flagged: false, difference };
  }
  return { status: "mismatch_resolved", finalAmount: secondCount, flagged: true, difference };
}
