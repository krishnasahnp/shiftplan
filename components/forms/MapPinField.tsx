'use client';
import * as React from 'react';
import { Navigation, Search, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { InteractiveMap } from '@/components/maps/InteractiveMap';
import {
  reverseGeocodeOSM,
  saveLocationToStore,
  searchPlacesOSM,
  type OsmPlace,
} from '@/lib/maps/osm';

interface MapPinFieldProps {
  lat: number;
  lng: number;
  radiusM: number;
  onChange: (next: { lat: number; lng: number; radiusM: number }) => void;
  onAddressSelect?: (address: string) => void;
}

export function MapPinField({
  lat,
  lng,
  radiusM,
  onChange,
  onAddressSelect,
}: MapPinFieldProps) {
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<OsmPlace[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [locating, setLocating] = React.useState(false);

  const handleSearch = async () => {
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      const places = await searchPlacesOSM(query);
      setResults(places);
      if (places.length === 0) {
        toast.info('No matching places found on OpenStreetMap');
      }
    } finally {
      setSearching(false);
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        onChange({ lat: nextLat, lng: nextLng, radiusM });
        const addr = await reverseGeocodeOSM(nextLat, nextLng);
        await saveLocationToStore({
          lat: nextLat,
          lng: nextLng,
          accuracy: pos.coords.accuracy,
          address: addr ?? undefined,
          updatedAt: new Date().toISOString(),
        });
        if (addr && onAddressSelect) {
          onAddressSelect(addr);
        }
        setLocating(false);
        toast.success('Current GPS location captured & stored');
      },
      () => {
        setLocating(false);
        toast.error('Could not access GPS location');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="space-y-3 rounded-[22px] border border-border bg-card p-3.5">
      {/* OpenStreetMap Places Search */}
      <div className="space-y-1.5">
        <Label>Search Place (OpenStreetMap)</Label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              placeholder="Search address or postcode..."
              className="h-11 pl-9 text-sm"
            />
          </div>
          <Button
            type="button"
            variant="soft"
            size="sm"
            className="h-11 px-3.5"
            disabled={searching}
            onClick={() => void handleSearch()}
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Find'}
          </Button>
        </div>

        {results.length > 0 ? (
          <div className="max-h-36 overflow-y-auto rounded-2xl border border-border bg-muted/50 divide-y divide-border/60">
            {results.map((p) => (
              <button
                key={p.placeId}
                type="button"
                onClick={() => {
                  onChange({
                    lat: Number(p.lat.toFixed(6)),
                    lng: Number(p.lng.toFixed(6)),
                    radiusM,
                  });
                  if (onAddressSelect) onAddressSelect(p.address);
                  setResults([]);
                  setQuery(p.name);
                }}
                className="w-full px-3 py-2 text-left hover:bg-primary-soft/40 cursor-pointer"
              >
                <p className="text-xs font-bold truncate">{p.name}</p>
                <p className="text-[10px] text-muted-foreground truncate">{p.address}</p>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <InteractiveMap
        lat={lat}
        lng={lng}
        radiusM={radiusM}
        onMapPick={(nextLat, nextLng) => onChange({ lat: nextLat, lng: nextLng, radiusM })}
      />

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="mb-1 block">Latitude</Label>
          <Input
            type="number"
            step="0.0001"
            value={lat}
            onChange={(e) =>
              onChange({ lat: parseFloat(e.target.value) || 0, lng, radiusM })
            }
            className="h-11 text-sm tabular-nums"
          />
        </div>
        <div>
          <Label className="mb-1 block">Longitude</Label>
          <Input
            type="number"
            step="0.0001"
            value={lng}
            onChange={(e) =>
              onChange({ lat, lng: parseFloat(e.target.value) || 0, radiusM })
            }
            className="h-11 text-sm tabular-nums"
          />
        </div>
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between text-xs font-bold">
          <span>Geofence Radius</span>
          <span className="text-primary tabular-nums">{radiusM} metres</span>
        </div>
        <Slider
          min={30}
          max={300}
          step={10}
          value={[radiusM]}
          onValueChange={([v]) => onChange({ lat, lng, radiusM: v })}
        />
      </div>

      <Button
        type="button"
        variant="soft"
        size="sm"
        className="w-full"
        disabled={locating}
        onClick={useCurrentLocation}
      >
        <Navigation className="h-4 w-4" />
        {locating ? 'Getting GPS...' : 'Use & store my current GPS location'}
      </Button>
    </div>
  );
}
