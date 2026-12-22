'use client';
import * as React from 'react';
import { useTheme } from 'next-themes';
import { Navigation, MapPin } from 'lucide-react';
import { getOsmDirectionsUrl } from '@/lib/maps/osm';
import { formatDistance, haversineDistanceM } from '@/lib/geo';
import { cn } from '@/lib/utils';

const GOOGLE_DARK_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#0c0c0e' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#000000' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a94a6' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1b2230' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#004aad' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#050b16' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#6b7280' }] },
];

function latLngToTile(lat: number, lng: number, zoom: number) {
  const n = 2 ** zoom;
  const latRad = (lat * Math.PI) / 180;
  const xFloat = ((lng + 180) / 360) * n;
  const yFloat =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return {
    x: Math.floor(xFloat),
    y: Math.floor(yFloat),
  };
}

interface InteractiveMapProps {
  lat: number;
  lng: number;
  radiusM?: number;
  userLat?: number;
  userLng?: number;
  heightClass?: string;
  onMapPick?: (lat: number, lng: number) => void;
  className?: string;
}

export function InteractiveMap({
  lat,
  lng,
  radiusM = 100,
  userLat,
  userLng,
  heightClass = 'h-44',
  onMapPick,
  className,
}: InteractiveMapProps) {
  const { resolvedTheme } = useTheme();
  const mapRef = React.useRef<HTMLDivElement | null>(null);
  const gMapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const [gMapsReady, setGMapsReady] = React.useState(false);

  const distanceM =
    userLat !== undefined && userLng !== undefined
      ? haversineDistanceM(userLat, userLng, lat, lng)
      : null;

  // Load Google Maps JS API dynamically when key is configured
  React.useEffect(() => {
    if (!gMapsKey || typeof window === 'undefined') return;
    const win = window as unknown as { google?: { maps?: unknown } };
    if (win.google?.maps) {
      setGMapsReady(true);
      return;
    }
    const existing = document.getElementById('gmaps-js-sdk');
    if (existing) {
      existing.addEventListener('load', () => setGMapsReady(true));
      return;
    }
    const script = document.createElement('script');
    script.id = 'gmaps-js-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${gMapsKey}&libraries=places`;
    script.async = true;
    script.onload = () => setGMapsReady(true);
    document.head.appendChild(script);
  }, [gMapsKey]);

  // Render Google Maps JS API instance with light/dark theme
  React.useEffect(() => {
    if (!gMapsReady || !mapRef.current) return;
    const win = window as unknown as {
      google?: {
        maps: {
          Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
            addListener: (ev: string, cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void) => void;
          };
          Marker: new (opts: Record<string, unknown>) => void;
          Circle: new (opts: Record<string, unknown>) => void;
        };
      };
    };
    const gm = win.google?.maps;
    if (!gm) return;

    const map = new gm.Map(mapRef.current, {
      center: { lat, lng },
      zoom: 16,
      disableDefaultUI: true,
      zoomControl: true,
      styles: resolvedTheme === 'dark' ? GOOGLE_DARK_STYLE : undefined,
    });

    new gm.Marker({
      position: { lat, lng },
      map,
      title: 'Site Location',
    });

    new gm.Circle({
      map,
      center: { lat, lng },
      radius: radiusM,
      fillColor: '#004aad',
      fillOpacity: 0.18,
      strokeColor: '#004aad',
      strokeOpacity: 0.8,
      strokeWeight: 2,
    });

    if (userLat !== undefined && userLng !== undefined) {
      new gm.Marker({
        position: { lat: userLat, lng: userLng },
        map,
        title: 'Your Location',
      });
    }

    if (onMapPick) {
      map.addListener('click', (e) => {
        if (e.latLng) {
          onMapPick(
            Number(e.latLng.lat().toFixed(6)),
            Number(e.latLng.lng().toFixed(6)),
          );
        }
      });
    }
  }, [gMapsReady, lat, lng, radiusM, userLat, userLng, resolvedTheme, onMapPick]);

  const zoom = 16;
  const centerTile = latLngToTile(lat, lng, zoom);
  const dirUrl = getOsmDirectionsUrl(lat, lng, userLat, userLng);

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-primary-soft/50 via-background to-primary-soft/30',
        heightClass,
        className,
      )}
    >
      {gMapsKey && gMapsReady ? (
        <div ref={mapRef} className="h-full w-full" />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
          {/* OpenStreetMap 3x3 Raster Tile Grid */}
          <div
            className={cn(
              'grid grid-cols-3 w-[384px] h-[384px] shrink-0 opacity-90',
              resolvedTheme === 'dark' && 'invert hue-rotate-180 brightness-90 contrast-95',
            )}
          >
            {[-1, 0, 1].map((dy) =>
              [-1, 0, 1].map((dx) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`${dx}_${dy}`}
                  src={`https://tile.openstreetmap.org/${zoom}/${centerTile.x + dx}/${centerTile.y + dy}.png`}
                  alt=""
                  className="h-32 w-32 object-cover"
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.style.opacity = '0';
                  }}
                />
              )),
            )}
          </div>

          {/* Geofence Circle + Pin Overlay */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              className="flex items-center justify-center rounded-full border-2 border-primary/70 bg-primary/15"
              style={{
                width: `${Math.min(120, Math.max(44, radiusM / 2))}px`,
                height: `${Math.min(120, Math.max(44, radiusM / 2))}px`,
              }}
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-white shadow-md">
                <MapPin className="h-4 w-4" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overlay Coordinates, Distance & Directions Pill */}
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
        <span className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-card/95 px-2.5 py-1 text-[10px] font-bold tabular-nums shadow-md backdrop-blur-md">
          <MapPin className="h-3 w-3 text-primary" />
          {lat.toFixed(4)}, {lng.toFixed(4)}
          {distanceM !== null ? ` · ${formatDistance(distanceM)}` : ` · ${radiusM}m`}
        </span>

        <a
          href={dirUrl}
          target="_blank"
          rel="noreferrer"
          className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[10px] font-bold text-white shadow-md"
        >
          <Navigation className="h-3 w-3" />
          Directions
        </a>
      </div>
    </div>
  );
}
