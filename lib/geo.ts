const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes Haversine distance in metres between two WGS84 coordinates.
 */
export function haversineDistanceM(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_M * c);
}

/**
 * Checks whether GPS accuracy is acceptable for a given geofence radius.
 */
export function isAccuracyAcceptable(accuracyM: number, radiusM: number): boolean {
  return accuracyM <= Math.max(100, radiusM);
}

/**
 * Allows a small tolerance of min(accuracy, 25m) for GPS boundary jitter.
 */
export function isWithinGeofence(
  distanceM: number,
  radiusM: number,
  accuracyM = 0,
): boolean {
  const tolerance = Math.min(Math.max(0, accuracyM), 25);
  return distanceM <= radiusM + tolerance;
}

export function formatDistance(distanceM: number): string {
  if (distanceM < 1000) return `${Math.round(distanceM)} m`;
  return `${(distanceM / 1000).toFixed(1)} km`;
}
