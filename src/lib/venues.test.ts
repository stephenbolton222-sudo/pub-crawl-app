import { describe, expect, it } from "vitest";
import { runSlot, summarizeVenue, type PastShow } from "./venues";

describe("runSlot", () => {
  it("buckets times into runs", () => {
    expect(runSlot("07:00:00")).toBe("Breakfast");
    expect(runSlot("10:59")).toBe("Breakfast");
    expect(runSlot("11:00")).toBe("Lunch");
    expect(runSlot("15:59")).toBe("Lunch");
    expect(runSlot("16:00")).toBe("Dinner");
    expect(runSlot(null)).toBeNull();
  });
});

describe("summarizeVenue", () => {
  // Annie Bailey's rows from the 2026 "Detail1" tab ($1,549.21 over 8 shows).
  const annies: PastShow[] = [
    ["2026-03-14", "13:00", 13600],
    ["2026-03-14", "17:00", 27200],
    ["2026-03-14", "21:00", 15600],
    ["2026-03-15", "11:30", 15921],
    ["2026-03-15", "17:00", 20100],
    ["2026-03-16", "17:00", 13100],
    ["2026-03-17", "07:00", 11500],
    ["2026-03-17", "13:00", 37900],
  ].map(([showDate, showTime, amountCents]) => ({
    showDate: showDate as string,
    showTime: showTime as string,
    outcome: "performed",
    amountCents: amountCents as number,
  }));

  it("totals and averages paid shows", () => {
    const s = summarizeVenue(annies);
    expect(s.totalCents).toBe(154_921);
    expect(s.paidShows).toBe(8);
    expect(s.averageCents).toBe(19_365);
  });

  it("picks the slot with the best average", () => {
    const s = summarizeVenue(annies);
    expect(s.bestSlot?.slot).toBe("Lunch"); // (136 + 159.21 + 379) / 3 = 224.74
    expect(s.bestSlot?.averageCents).toBe(22_474);
  });

  it("separates skipped stops from shows danced", () => {
    const s = summarizeVenue([
      { showDate: "2026-03-13", showTime: "11:15", outcome: "no_audience", amountCents: null },
      { showDate: "2026-03-13", showTime: "10:00", outcome: "free_show", amountCents: null },
      { showDate: "2026-03-17", showTime: "20:00", outcome: "cancelled", amountCents: null },
    ]);
    expect(s.shows).toBe(1); // the free show
    expect(s.paidShows).toBe(0);
    expect(s.skipped).toBe(2);
    expect(s.averageCents).toBe(0);
    expect(s.bestSlot).toBeNull();
  });

  it("does not let skipped stops drag down the average", () => {
    const s = summarizeVenue([
      { showDate: "2026-03-13", showTime: "17:00", outcome: "performed", amountCents: 20_000 },
      { showDate: "2026-03-14", showTime: "11:15", outcome: "no_audience", amountCents: null },
    ]);
    expect(s.averageCents).toBe(20_000);
    expect(s.skipped).toBe(1);
  });
});
