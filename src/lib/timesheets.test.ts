import { describe, expect, it } from "vitest";
import { pairPunches, roundPunchTime, shiftHours, totalWeightedHours, type Punch } from "./timesheets";

const settings = { roundingMinutes: 15, leaderMultiplier: 1.5 };

/** 2026-03-17 at hh:mm Eastern (EDT, UTC−4) as epoch ms. */
const at = (hh: number, mm: number) => Date.UTC(2026, 2, 17, hh + 4, mm);

describe("roundPunchTime", () => {
  it("rounds to the nearest 15 minutes", () => {
    expect(roundPunchTime(at(9, 7), 15)).toBe(at(9, 0));
    expect(roundPunchTime(at(9, 8), 15)).toBe(at(9, 15));
    expect(roundPunchTime(at(9, 52), 15)).toBe(at(9, 45));
    expect(roundPunchTime(at(9, 53), 15)).toBe(at(10, 0));
  });

  it("rounds an exact half up", () => {
    expect(roundPunchTime(at(9, 7) + 30_000, 15)).toBe(at(9, 15)); // 9:07:30
  });

  it("leaves times alone when rounding is off", () => {
    expect(roundPunchTime(at(9, 7), 0)).toBe(at(9, 7));
  });
});

describe("shiftHours", () => {
  it("rounds both punches and computes hours", () => {
    const s = shiftHours({ inTime: at(9, 8), outTime: at(13, 52), isLeaderShift: false, danced: true }, settings);
    expect(s.hours).toBe(4_500); // 9:15 → 13:45
    expect(s.weightedHours).toBe(4_500);
  });

  it("pays a dancing leader 1.5×", () => {
    const s = shiftHours({ inTime: at(9, 0), outTime: at(13, 0), isLeaderShift: true, danced: true }, settings);
    expect(s.multiplier).toBe(1.5);
    expect(s.weightedHours).toBe(6_000);
  });

  it("pays a non-dancing leader the regular rate", () => {
    const s = shiftHours({ inTime: at(9, 0), outTime: at(13, 0), isLeaderShift: true, danced: false }, settings);
    expect(s.weightedHours).toBe(4_000);
  });

  it("pays nothing and flags a missing check-out", () => {
    const s = shiftHours({ inTime: at(9, 0), outTime: null, isLeaderShift: false, danced: true }, settings);
    expect(s.weightedHours).toBe(0);
    expect(s.flags).toContain("missing_out");
  });

  it("uses the multiplier from settings", () => {
    const s = shiftHours(
      { inTime: at(9, 0), outTime: at(11, 0), isLeaderShift: true, danced: true },
      { roundingMinutes: 15, leaderMultiplier: 2 },
    );
    expect(s.weightedHours).toBe(4_000);
  });
});

describe("pairPunches", () => {
  const p = (id: string, who: string, direction: "in" | "out", time: number): Punch => ({
    id,
    participantId: who,
    direction,
    time,
  });

  it("pairs in and out per participant regardless of input order", () => {
    const { shifts, orphans } = pairPunches([
      p("2", "amy", "out", at(13, 0)),
      p("3", "ben", "in", at(9, 5)),
      p("1", "amy", "in", at(9, 0)),
      p("4", "ben", "out", at(12, 0)),
    ]);
    expect(orphans).toEqual([]);
    expect(shifts).toHaveLength(2);
    expect(shifts.every((s) => s.outPunch && s.flags.length === 0)).toBe(true);
  });

  it("flags an in followed by another in", () => {
    const { shifts } = pairPunches([
      p("1", "amy", "in", at(9, 0)),
      p("2", "amy", "in", at(17, 0)),
      p("3", "amy", "out", at(20, 0)),
    ]);
    expect(shifts[0].flags).toEqual(["missing_out"]);
    expect(shifts[1].outPunch?.id).toBe("3");
  });

  it("flags a trailing in with no out", () => {
    const { shifts } = pairPunches([p("1", "amy", "in", at(9, 0))]);
    expect(shifts[0].flags).toEqual(["missing_out"]);
  });

  it("returns an out with no in as an orphan", () => {
    const { shifts, orphans } = pairPunches([p("1", "amy", "out", at(9, 0))]);
    expect(shifts).toEqual([]);
    expect(orphans.map((o) => o.id)).toEqual(["1"]);
  });
});

describe("totalWeightedHours", () => {
  it("sums weighted hours", () => {
    expect(totalWeightedHours([{ weightedHours: 4_500 }, { weightedHours: 6_000 }])).toBe(10_500);
  });
});
