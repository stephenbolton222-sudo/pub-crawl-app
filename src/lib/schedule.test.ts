import { describe, expect, it } from "vitest";
import {
  arrivalTime,
  format12h,
  slotForRun,
  sortIssues,
  validateRun,
  weekdayOf,
  type ValidateInput,
} from "./schedule";

describe("time helpers", () => {
  it("formats 12-hour times", () => {
    expect(format12h("17:45:00")).toBe("5:45pm");
    expect(format12h("07:00")).toBe("7:00am");
    expect(format12h("12:00")).toBe("12:00pm");
    expect(format12h("00:30")).toBe("12:30am");
  });

  it("knows the weekday of a date", () => {
    expect(weekdayOf("2026-03-13")).toBe("Friday");
    expect(weekdayOf("2027-03-17")).toBe("Wednesday");
  });

  it("maps runs to slots by name, then by time", () => {
    expect(slotForRun("Dinner Run", "16:00")).toBe("Dinner");
    expect(slotForRun("Shows", "09:00")).toBe("Breakfast");
  });
});

describe("arrivalTime (rule 20)", () => {
  it("is the earliest team departure minus the buffer", () => {
    // 2026 Saturday breakfast: teams left 6:45, 6:45 and 7:10.
    expect(arrivalTime("07:00", ["06:45", "07:10", "06:45"], 15)).toBe("06:30");
  });

  it("falls back to the run start when no departures are set", () => {
    expect(arrivalTime("11:00", [null, null], 15)).toBe("10:45");
  });
});

function base(): ValidateInput {
  return {
    run: { date: "2027-03-13", name: "Lunch", starts_at: "11:00" }, // Saturday
    teams: [{ id: "t1", number: 1, departure_time: "11:00", walking: false, carries_flooring: false }],
    members: [
      { team_id: "t1", participant_id: "amy", driver_id: null, role: "leader" },
      { team_id: "t1", participant_id: "ben", driver_id: null, role: "leader" },
      { team_id: "t1", participant_id: "cat", driver_id: null, role: "member" },
      { team_id: "t1", participant_id: null, driver_id: "d1", role: "driver" },
    ],
    people: [
      { id: "amy", name: "Amy", can_lead: true },
      { id: "ben", name: "Ben", can_lead: true },
      { id: "cat", name: "Cat", can_lead: false },
    ],
    drivers: [{ id: "d1", name: "Dee", seats: 4 }],
    shows: [
      { team_id: "t1", venue_id: "v1", scheduled_start: "11:15" },
      { team_id: "t1", venue_id: "v2", scheduled_start: "12:00" },
    ],
    venues: [
      { id: "v1", name: "Yorgo's", needs_flooring: false, windows: [], max_visits: null },
      { id: "v2", name: "Lyndon Diner", needs_flooring: false, windows: [], max_visits: null },
    ],
    available: new Set(["amy", "ben", "cat"]),
    eventVisits: new Map([
      ["v1", 1],
      ["v2", 1],
    ]),
    showMinutes: 15,
    travelBufferMinutes: 10,
  };
}

describe("validateRun", () => {
  it("passes a well-formed team", () => {
    expect(validateRun(base())).toEqual([]);
  });

  it("rule 14: flags dancers who didn't sign up for the run", () => {
    const input = base();
    input.available.delete("cat");
    expect(validateRun(input)).toEqual([expect.objectContaining({ rule: 14, level: "warning", message: "Cat didn't sign up for this run." })]);
  });

  it("rule 15: needs enough seats unless walking", () => {
    const input = base();
    input.drivers[0].seats = 2;
    expect(validateRun(input)[0]).toMatchObject({ rule: 15, level: "error", message: "Team 1 has 3 dancers but only 2 seats." });
    input.teams[0].walking = true;
    expect(validateRun(input)).toEqual([]);
  });

  it("rule 15: no driver at all", () => {
    const input = base();
    input.members = input.members.filter((m) => m.role !== "driver");
    expect(validateRun(input)[0].message).toBe("Team 1 has no driver.");
  });

  it("rule 16: no leader is an error, one leader a warning, unapproved leader a warning", () => {
    const input = base();
    input.members[1].role = "member";
    expect(validateRun(input)).toEqual([expect.objectContaining({ rule: 16, level: "warning" })]);
    input.members[0].role = "member";
    expect(validateRun(input)).toEqual([expect.objectContaining({ rule: 16, level: "error", message: "Team 1 has no leader." })]);
    const again = base();
    again.members[2].role = "leader";
    expect(validateRun(again).some((i) => i.message.includes("Cat leads Team 1"))).toBe(true);
  });

  it("rule 17: tight gaps and stops before departure", () => {
    const input = base();
    input.shows[1].scheduled_start = "11:30";
    expect(validateRun(input)[0]).toMatchObject({ rule: 17, level: "warning" });
    const early = base();
    early.shows[0].scheduled_start = "10:45";
    expect(validateRun(early).some((i) => i.rule === 17 && i.level === "error")).toBe(true);
  });

  it("rule 18: flooring", () => {
    const input = base();
    input.venues[0].needs_flooring = true;
    expect(validateRun(input)[0]).toMatchObject({ rule: 18, level: "error" });
    input.teams[0].carries_flooring = true;
    expect(validateRun(input)).toEqual([]);
  });

  it("rule 19: preferred windows and max visits", () => {
    const input = base();
    input.venues[0].windows = [{ day: "Saturday", slots: ["Dinner"] }]; // Yorgo's: weekend evenings only
    expect(validateRun(input)[0]).toMatchObject({ rule: 19, message: "Yorgo's prefers other times than Saturday lunch." });
    input.venues[0].windows = [{ day: "Saturday", slots: ["Lunch"] }];
    input.venues[1].max_visits = 2;
    input.eventVisits.set("v2", 3);
    expect(validateRun(input)).toEqual([expect.objectContaining({ rule: 19, message: "Lyndon Diner is booked 3 times this crawl (limit 2)." })]);
  });

  it("sorts errors before warnings", () => {
    const sorted = sortIssues([
      { level: "warning", rule: 16, team: 1, message: "w" },
      { level: "error", rule: 15, team: 2, message: "e" },
    ]);
    expect(sorted.map((i) => i.level)).toEqual(["error", "warning"]);
  });
});
