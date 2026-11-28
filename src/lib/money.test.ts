import { describe, expect, it } from "vitest";
import {
  computePayouts,
  distributablePool,
  formatDollars,
  hourlyWage,
  mileageAmount,
  remainder,
  theoreticalRemainder,
  toCents,
  toMilliHours,
} from "./money";

/**
 * Reference figures from docs/spec.md §2. Only 2026 follows the rule-10
 * formula exactly; 2024 ($17.00) and 2025 ($15.30) were rounded down by hand.
 */
const YEARS = {
  2026: { income: 35_311.5, mileage: 385.7, supplies: 88.56, hours: 1_879.15, wage: 18.53 },
};

describe("2026 reference figures", () => {
  const y = YEARS[2026];
  const pool = distributablePool({
    totalIncome: toCents(y.income),
    mileage: toCents(y.mileage),
    supplyExpenses: toCents(y.supplies),
  });
  const hours = toMilliHours(y.hours);
  const wage = hourlyWage(pool, hours);

  it("distributable pool is $34,837.24", () => {
    expect(pool).toBe(3_483_724);
  });

  it("wage floors to $18.53", () => {
    expect(wage).toBe(1853);
    expect(formatDollars(wage)).toBe("$18.53");
  });

  it("remainder before per-check rounding is about $16.59", () => {
    expect(theoreticalRemainder(pool, hours, wage) / 100).toBeCloseTo(16.59, 2);
  });
});

describe("hourlyWage", () => {
  it("2026 formula reproduces $18.53 exactly", () => {
    const y = YEARS[2026];
    const pool = toCents(y.income) - toCents(y.mileage) - toCents(y.supplies);
    expect(hourlyWage(pool, toMilliHours(y.hours))).toBe(toCents(y.wage));
  });

  it("floors rather than rounds", () => {
    // $100 / 3 h = 33.333… → 33.33; $200 / 3 h = 66.666… → 66.66
    expect(hourlyWage(10_000, 3_000)).toBe(3333);
    expect(hourlyWage(20_000, 3_000)).toBe(6666);
  });

  it("is zero with no hours or no money", () => {
    expect(hourlyWage(10_000, 0)).toBe(0);
    expect(hourlyWage(0, 1_000)).toBe(0);
    expect(hourlyWage(-500, 1_000)).toBe(0);
  });
});

describe("computePayouts and remainder", () => {
  it("pays weighted hours × wage less deductions", () => {
    const [p] = computePayouts(
      [{ participantId: "a", weightedHours: toMilliHours(10.5), deductions: 2_500 }],
      1853,
    );
    expect(p.gross).toBe(19_457); // 10.5 × 18.53 = 194.565 → 194.57 (rounded per check)
    expect(p.net).toBe(16_957);
  });

  it("remainder is pool minus all gross checks and is never negative at a floored wage", () => {
    const pool = 10_000;
    const inputs = [
      { participantId: "a", weightedHours: 1_000 },
      { participantId: "b", weightedHours: 1_000 },
      { participantId: "c", weightedHours: 1_000 },
    ];
    const wage = hourlyWage(pool, 3_000);
    const payouts = computePayouts(inputs, wage);
    expect(remainder(pool, payouts)).toBe(1); // 3 × 33.33 = 99.99
  });

  it("deductions do not reduce the remainder", () => {
    const payouts = computePayouts([{ participantId: "a", weightedHours: 1_000, deductions: 500 }], 1_000);
    expect(remainder(1_000, payouts)).toBe(0);
  });
});

describe("mileageAmount", () => {
  it("multiplies miles by the rate and adds parking", () => {
    // 750 mi × $0.50 + $10.70 parking (illustrative split of the 2026 total)
    expect(mileageAmount(750, 50, toCents(10.7))).toBe(toCents(385.7));
    expect(mileageAmount(12.3, 50)).toBe(615); // 6.15
  });
});

describe("formatDollars", () => {
  it("formats with separators and sign", () => {
    expect(formatDollars(3_483_724)).toBe("$34,837.24");
    expect(formatDollars(-5)).toBe("-$0.05");
  });
});
