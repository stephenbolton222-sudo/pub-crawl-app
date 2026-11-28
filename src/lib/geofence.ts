/** Geofence check at punch time (spec §7 rule 1). Location is read once, never tracked. */

export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6_371_008.8;

/** Great-circle distance in metres (haversine). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type GeofenceResult =
  | { status: "inside"; distanceM: number }
  | { status: "outside"; distanceM: number }
  | { status: "unavailable" };

/**
 * `inside` is accepted. `outside` and `unavailable` (location denied or
 * missing) need a note and are flagged for organizer review.
 */
export function checkGeofence(
  position: LatLng | null | undefined,
  studio: LatLng,
  radiusM: number,
): GeofenceResult {
  if (!position) return { status: "unavailable" };
  const distanceM = distanceMeters(position, studio);
  return distanceM <= radiusM ? { status: "inside", distanceM } : { status: "outside", distanceM };
}

export function geofenceNeedsNote(result: GeofenceResult): boolean {
  return result.status !== "inside";
}
