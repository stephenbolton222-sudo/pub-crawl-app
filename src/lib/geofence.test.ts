import { describe, expect, it } from "vitest";
import { checkGeofence, distanceMeters, geofenceNeedsNote } from "./geofence";

// Penn Square, Lancaster PA (illustrative studio location).
const studio = { lat: 40.0379, lng: -76.3055 };

describe("distanceMeters", () => {
  it("is zero for the same point", () => {
    expect(distanceMeters(studio, studio)).toBe(0);
  });

  it("measures about 111 km per degree of latitude", () => {
    const d = distanceMeters({ lat: 40, lng: -76 }, { lat: 41, lng: -76 });
    expect(d).toBeGreaterThan(110_000);
    expect(d).toBeLessThan(112_000);
  });
});

describe("checkGeofence", () => {
  const radius = 400;

  it("accepts a punch inside the radius", () => {
    const nearby = { lat: studio.lat + 0.001, lng: studio.lng }; // ~111 m
    const r = checkGeofence(nearby, studio, radius);
    expect(r.status).toBe("inside");
    expect(geofenceNeedsNote(r)).toBe(false);
  });

  it("flags a punch outside the radius", () => {
    const far = { lat: studio.lat + 0.01, lng: studio.lng }; // ~1.1 km
    const r = checkGeofence(far, studio, radius);
    expect(r.status).toBe("outside");
    expect(geofenceNeedsNote(r)).toBe(true);
  });

  it("treats denied location as needing a note", () => {
    const r = checkGeofence(null, studio, radius);
    expect(r.status).toBe("unavailable");
    expect(geofenceNeedsNote(r)).toBe(true);
  });

  it("uses the configured radius", () => {
    const p = { lat: studio.lat + 0.004, lng: studio.lng }; // ~445 m
    expect(checkGeofence(p, studio, 400).status).toBe("outside");
    expect(checkGeofence(p, studio, 500).status).toBe("inside");
  });
});
