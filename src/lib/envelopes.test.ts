import { describe, expect, it } from "vitest";
import { reconcileEnvelope } from "./envelopes";

describe("reconcileEnvelope", () => {
  it("is uncounted with no counts", () => {
    expect(reconcileEnvelope({ firstCount: null, secondCount: null }).status).toBe("uncounted");
  });

  it("waits for the second count", () => {
    const r = reconcileEnvelope({ firstCount: 12_300, secondCount: null });
    expect(r.status).toBe("awaiting_second_count");
    expect(r.finalAmount).toBeNull();
  });

  it("accepts matching counts", () => {
    const r = reconcileEnvelope({ firstCount: 12_300, secondCount: 12_300 });
    expect(r).toEqual({ status: "matched", finalAmount: 12_300, flagged: false, difference: 0 });
  });

  it("flags a mismatch and uses the second count", () => {
    const r = reconcileEnvelope({ firstCount: 12_300, secondCount: 12_800 });
    expect(r.status).toBe("mismatch_resolved");
    expect(r.flagged).toBe(true);
    expect(r.finalAmount).toBe(12_800);
    expect(r.difference).toBe(500);
  });
});
