/**
 * Money math for the zero-net crawl (spec §7 rules 10–12).
 *
 * All money is integer cents. Hours are integer thousandths of an hour
 * ("milli-hours") so the wage floor is exact: 1,879.15 h → 1_879_150.
 */

export type Cents = number;
export type MilliHours = number;

export function toCents(dollars: number): Cents {
  return Math.round(dollars * 100);
}

export function toMilliHours(hours: number): MilliHours {
  return Math.round(hours * 1000);
}

export function formatDollars(cents: Cents): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100).toLocaleString("en-US");
  return `${sign}$${whole}.${String(abs % 100).padStart(2, "0")}`;
}

export interface PoolInputs {
  totalIncome: Cents;
  mileage: Cents;
  supplyExpenses: Cents;
}

/** Money left to pay dancers: income − mileage − supply expenses. */
export function distributablePool({ totalIncome, mileage, supplyExpenses }: PoolInputs): Cents {
  return totalIncome - mileage - supplyExpenses;
}

/**
 * Hourly wage in cents = pool ÷ total weighted hours, floored to the cent
 * (rule 10). Returns 0 when there are no hours or nothing to pay.
 */
export function hourlyWage(pool: Cents, totalWeightedHours: MilliHours): Cents {
  if (totalWeightedHours <= 0 || pool <= 0) return 0;
  return Math.floor((pool * 1000) / totalWeightedHours);
}

/** Gross pay for one person, rounded to the nearest cent. */
export function grossPay(weightedHours: MilliHours, wage: Cents): Cents {
  return Math.round((weightedHours * wage) / 1000);
}

export interface PayoutInput {
  participantId: string;
  weightedHours: MilliHours;
  /** e.g. dress or vest rental. */
  deductions?: Cents;
}

export interface Payout extends PayoutInput {
  gross: Cents;
  deductions: Cents;
  net: Cents;
}

/** Rule 12: gross = weighted hours × wage; net = gross − deductions. */
export function computePayouts(inputs: PayoutInput[], wage: Cents): Payout[] {
  return inputs.map((p) => {
    const gross = grossPay(p.weightedHours, wage);
    const deductions = p.deductions ?? 0;
    return { ...p, gross, deductions, net: gross - deductions };
  });
}

/**
 * Rule 11: what is left after paying everyone (goes to the booster club).
 * Uses the actual per-check gross amounts, so per-check rounding is included.
 * Deductions stay in the pool's favour, so they are not subtracted here.
 */
export function remainder(pool: Cents, payouts: Pick<Payout, "gross">[]): Cents {
  return pool - payouts.reduce((sum, p) => sum + p.gross, 0);
}

/** Remainder before per-check rounding: pool − total hours × wage, in cents (may be fractional). */
export function theoreticalRemainder(pool: Cents, totalWeightedHours: MilliHours, wage: Cents): number {
  return pool - (totalWeightedHours * wage) / 1000;
}

/** Rule 13: mileage reimbursement = miles × rate + parking. */
export function mileageAmount(miles: number, rateCentsPerMile: number, parking: Cents = 0): Cents {
  return Math.round(miles * rateCentsPerMile) + parking;
}
