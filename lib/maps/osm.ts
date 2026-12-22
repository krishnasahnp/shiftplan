import { db } from '@/lib/db/dexie';

export interface OsmPlace {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface StoredLocation {
  lat: number;
  lng: number;
  accuracy: number;
  address?: string;
  updatedAt: string;
}

/**
 * Search places & UK addresses using OpenStreetMap Nominatim Places API.
 */
export async function searchPlacesOSM(query: string): Promise<OsmPlace[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const rows = (await res.json()) as Array<{
    place_id: number;
    display_name: string;
    name?: string;
    lat: string;
    lon: string;
  }>;
  return rows.map((r) => ({
    placeId: String(r.place_id),
    name: r.name || r.display_name.split(',')[0],
    address: r.display_name,
    lat: parseFloat(r.lat),
    lng: parseFloat(r.lon),
  }));
}

/**
 * Reverse geocode coordinates into a readable address via OpenStreetMap Nominatim.
 */
export async function reverseGeocodeOSM(lat: number, lng: number): Promise<string | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as { display_name?: string };
    return data.display_name ?? null;
  } catch {
    return null;
  }
}

/**
 * Builds an OpenStreetMap OSRM directions URL (or Google Maps fallback) from current location to target.
 */
export function getOsmDirectionsUrl(
  toLat: number,
  toLng: number,
  fromLat?: number,
  fromLng?: number,
): string {
  if (fromLat !== undefined && fromLng !== undefined) {
    return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${fromLat}%2C${fromLng}%3B${toLat}%2C${toLng}`;
  }
  return `https://www.openstreetmap.org/?mlat=${toLat}&mlon=${toLng}#map=17/${toLat}/${toLng}`;
}

export function getGoogleDirectionsUrl(
  toLat: number,
  toLng: number,
  fromLat?: number,
  fromLng?: number,
): string {
  if (fromLat !== undefined && fromLng !== undefined) {
    return `https://www.google.com/maps/dir/?api=1&origin=${fromLat},${fromLng}&destination=${toLat},${toLng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${toLat},${toLng}`;
}

/**
 * Persists the latest captured GPS location in IndexedDB (Dexie meta store).
 */
export async function saveLocationToStore(loc: StoredLocation): Promise<void> {
  await db.meta.put({ key: 'lastLocation', value: loc });
}

export async function getLocationFromStore(): Promise<StoredLocation | null> {
  const row = await db.meta.get('lastLocation');
  return (row?.value as StoredLocation | undefined) ?? null;
}
