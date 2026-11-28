import { describe, expect, it } from "vitest";
import {
  clean,
  describeWindows,
  followUpState,
  groupByStatus,
  matchVenue,
  hasWindow,
  mergeWindows,
  parseWindows,
  todayIn,
  windowsFromForm,
} from "./outreach";

describe("windowsFromForm", () => {
  it("collects checked day/slot boxes in weekday order", () => {
    const form = new FormData();
    form.append("window:Sunday:Lunch", "on");
    form.append("window:Saturday:Dinner", "on");
    form.append("window:Saturday:Breakfast", "on");
    form.append("venue_name", "Ganly's");
    expect(windowsFromForm(form)).toEqual([
      { day: "Saturday", slots: ["Breakfast", "Dinner"] },
      { day: "Sunday", slots: ["Lunch"] },
    ]);
  });

  it("ignores unknown days and slots", () => {
    const form = new FormData();
    form.append("window:Funday:Lunch", "on");
    form.append("window:Monday:Brunch", "on");
    expect(windowsFromForm(form)).toEqual([]);
  });
});

describe("parseWindows / mergeWindows / hasWindow", () => {
  it("drops invalid stored values", () => {
    expect(parseWindows("nope")).toEqual([]);
    expect(parseWindows([{ day: "Friday", slots: ["Lunch", "Midnight"] }, { day: "X", slots: ["Lunch"] }])).toEqual([
      { day: "Friday", slots: ["Lunch"] },
    ]);
  });

  it("merges slots per day", () => {
    const merged = mergeWindows(
      [{ day: "Friday", slots: ["Lunch"] }],
      [
        { day: "Friday", slots: ["Dinner"] },
        { day: "Monday", slots: ["Breakfast"] },
      ],
    );
    expect(merged).toEqual([
      { day: "Monday", slots: ["Breakfast"] },
      { day: "Friday", slots: ["Lunch", "Dinner"] },
    ]);
    expect(hasWindow(merged, "Friday", "Dinner")).toBe(true);
    expect(hasWindow(merged, "Friday", "Breakfast")).toBe(false);
  });

  it("describes windows briefly", () => {
    expect(describeWindows([])).toBe("No preference given");
    expect(describeWindows([{ day: "Saturday", slots: ["Breakfast", "Dinner"] }])).toBe("Sat: Breakfast, Dinner");
  });
});

describe("followUpState", () => {
  it("classifies against today", () => {
    expect(followUpState("2027-01-10", false, "2027-01-11")).toBe("overdue");
    expect(followUpState("2027-01-11", false, "2027-01-11")).toBe("today");
    expect(followUpState("2027-01-12", false, "2027-01-11")).toBe("upcoming");
    expect(followUpState("2027-01-10", true, "2027-01-11")).toBe("none");
    expect(followUpState(null, false, "2027-01-11")).toBe("none");
  });

  it("uses the Eastern date, not UTC", () => {
    // 2027-01-12 03:00 UTC is still Jan 11 in New York.
    expect(todayIn("America/New_York", new Date("2027-01-12T03:00:00Z"))).toBe("2027-01-11");
  });
});

describe("groupByStatus", () => {
  it("returns every status column in order", () => {
    const groups = groupByStatus([
      { id: 1, status: "confirmed" },
      { id: 2, status: "prospect" },
    ]);
    expect(groups.map((g) => g.status)).toEqual([
      "prospect",
      "contacted",
      "interested",
      "confirmed",
      "declined",
      "ask_around",
    ]);
    expect(groups[0].items.map((i) => i.id)).toEqual([2]);
  });
});

describe("matchVenue", () => {
  const venues = [
    { name: "Ganly's" },
    { name: "Annie Bailey's" },
    { name: "Stubby's (Frederick St)" },
    { name: "Bert & The Elephant" },
  ];

  it("matches despite punctuation and generic words", () => {
    expect(matchVenue("Ganlys Irish Pub", venues)?.name).toBe("Ganly's");
    expect(matchVenue("Annie Bailey's Irish Pub & Restaurant", venues)?.name).toBe("Annie Bailey's");
    expect(matchVenue("Bert and the Elephant", venues)?.name).toBe("Bert & The Elephant");
  });

  it("returns null when nothing is close", () => {
    expect(matchVenue("Lucky Dog Cafe", venues)).toBeNull();
    expect(matchVenue("The Pub", venues)).toBeNull();
  });
});

describe("clean", () => {
  it("trims and nulls empty values", () => {
    expect(clean("  hi ")).toBe("hi");
    expect(clean("   ")).toBeNull();
    expect(clean(null)).toBeNull();
    expect(clean("abcdef", 3)).toBe("abc");
  });
});
