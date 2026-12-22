'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'motion/react';
import {
  MapPin,
  Camera,
  Navigation,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import { playAlertSound } from '@/lib/sound';
import { db } from '@/lib/db/dexie';
import { useClientSession } from '@/lib/auth/use-session';
import { enqueueOp } from '@/lib/sync/engine';
import { formatDistance, haversineDistanceM, isWithinGeofence } from '@/lib/geo';
import { minutesBetween } from '@/lib/time';
import { getOsmDirectionsUrl, saveLocationToStore } from '@/lib/maps/osm';
import { InteractiveMap } from '@/components/maps/InteractiveMap';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SelectField } from '@/components/forms/SelectField';
import { CameraCapture } from '@/components/features/CameraCapture';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';

export default function CheckInPage() {
  const router = useRouter();
  const { session } = useClientSession();
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];

  const [selectedWpId, setSelectedWpId] = React.useState('');
  const [coords, setCoords] = React.useState<{ lat: number; lng: number; acc: number } | null>(
    null,
  );
  const [gpsStatus, setGpsStatus] = React.useState<'locating' | 'ready' | 'denied'>('locating');
  const [submitting, setSubmitting] = React.useState(false);
  const [outsideOpen, setOutsideOpen] = React.useState(false);
  const [cameraOpen, setCameraOpen] = React.useState(false);
  const [elapsedTick, setElapsedTick] = React.useState(() => Date.now());

  React.useEffect(() => {
    const t = setInterval(() => setElapsedTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  React.useEffect(() => {
    if (!selectedWpId && workplaces.length > 0) {
      setSelectedWpId(workplaces[0].id);
    }
  }, [workplaces, selectedWpId]);

  const locate = React.useCallback(() => {
    setGpsStatus('locating');
    if (!navigator.geolocation) {
      setGpsStatus('denied');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          acc: pos.coords.accuracy,
        };
        setCoords(next);
        setGpsStatus('ready');
        void saveLocationToStore({
          lat: next.lat,
          lng: next.lng,
          accuracy: next.acc,
          updatedAt: new Date().toISOString(),
        });
      },
      () => {
        setGpsStatus('denied');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 },
    );
  }, []);

  React.useEffect(() => {
    locate();
  }, [locate]);

  if (!session) return null;

  const wp = workplaces.find((w) => w.id === selectedWpId) ?? workplaces[0];
  const openRecord = attendance.find(
    (a) => a.user_id === session.userId && !a.check_out_at,
  );

  const distanceM =
    wp && coords ? haversineDistanceM(coords.lat, coords.lng, wp.lat, wp.lng) : null;
  const within =
    wp && distanceM !== null
      ? isWithinGeofence(distanceM, wp.geofence_radius_m, coords?.acc ?? 0)
      : false;

  const performCheckIn = async (method: 'geofence' | 'photo', photoBlob?: Blob) => {
    if (!wp || submitting) return;
    setSubmitting(true);
    const clientId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const offline = !navigator.onLine;

    try {
      if (photoBlob) {
        await db.blobs.put({
          id: clientId,
          blob: photoBlob,
          path: `${session.orgId}/${wp.id}/${clientId}-in.webp`,
          created_at: nowIso,
        });
      }

      const record = {
        id: clientId,
        client_id: clientId,
        org_id: session.orgId,
        workplace_id: wp.id,
        user_id: session.userId,
        shift_id: null,
        check_in_at: nowIso,
        check_in_device_at: nowIso,
        check_in_method: method,
        check_in_lat: coords?.lat ?? null,
        check_in_lng: coords?.lng ?? null,
        check_in_accuracy_m: coords?.acc ?? null,
        check_in_distance_m: distanceM,
        late_minutes: 0,
        break_minutes: 30,
        worked_minutes: null,
        offline_captured: offline,
        status: (method === 'photo' || !within ? 'flagged' : 'open') as 'flagged' | 'open',
        flag_reason:
          method === 'photo'
            ? `Photo check-in${distanceM !== null ? ` (${distanceM}m)` : ''}`
            : null,
        updated_at: nowIso,
        _sync: offline ? ('pending' as const) : ('synced' as const),
      };

      await db.attendance.put(record);

      if (offline) {
        await enqueueOp('attendance.checkin', { ...record }, clientId);
        toast.success('Checked in offline — will sync automatically');
      } else {
        await fetch('/api/attendance/checkin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientId,
            workplaceId: wp.id,
            method,
            lat: coords?.lat,
            lng: coords?.lng,
            accuracyM: coords?.acc,
            deviceAt: nowIso,
            offlineCaptured: false,
          }),
        });
        toast.success(
          method === 'photo'
            ? 'Photo check-in submitted for supervisor review'
            : `Checked in at ${wp.name}`,
        );
        playAlertSound(method === 'photo' ? 'urgent' : 'success');
      }
      router.push('/dashboard');
    } finally {
      setSubmitting(false);
    }
  };

  const performCheckOut = async () => {
    if (!openRecord || submitting) return;
    setSubmitting(true);
    const nowIso = new Date().toISOString();
    const worked = Math.max(0, minutesBetween(openRecord.check_in_at, nowIso) - openRecord.break_minutes);
    const offline = !navigator.onLine;

    try {
      await db.attendance.update(openRecord.id, {
        check_out_at: nowIso,
        check_out_device_at: nowIso,
        check_out_method: 'geofence',
        worked_minutes: worked,
        status: 'closed',
        updated_at: nowIso,
        _sync: offline ? 'pending' : 'synced',
      });

      if (offline) {
        await enqueueOp('attendance.checkout', {
          attendanceId: openRecord.id,
          deviceAt: nowIso,
        });
        toast.success('Checked out offline — pending sync');
      } else {
        await fetch('/api/attendance/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attendanceId: openRecord.id,
            method: 'geofence',
            lat: coords?.lat,
            lng: coords?.lng,
            accuracyM: coords?.acc,
            deviceAt: nowIso,
          }),
        });
        toast.success('Checked out successfully');
      }
      router.push('/dashboard');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOrbTap = () => {
    if (openRecord) {
      void performCheckOut();
      return;
    }
    if (gpsStatus === 'ready' && within) {
      void performCheckIn('geofence');
    } else {
      setOutsideOpen(true);
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between overflow-y-auto bg-background px-4 py-4 safe-top safe-bottom no-scrollbar">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="flex h-10 w-10 items-center justify-center rounded-2xl bg-muted cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <Badge variant={gpsStatus === 'ready' && within ? 'success' : 'warning'}>
          {gpsStatus === 'locating'
            ? 'Locating GPS...'
            : gpsStatus === 'denied'
              ? 'GPS unavailable'
              : distanceM !== null
                ? `${formatDistance(distanceM)} from site`
                : 'Ready'}
        </Badge>
        <button
          type="button"
          onClick={locate}
          className="flex h-10 w-10 items-center justify-center rounded-2xl bg-muted cursor-pointer"
          aria-label="Refresh GPS"
        >
          <RefreshCw className={`h-4 w-4 ${gpsStatus === 'locating' ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="space-y-4">
        {openRecord ? (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Recording Shift Time
            </p>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-foreground">
              {(() => {
                const sec = Math.max(
                  0,
                  Math.floor((elapsedTick - new Date(openRecord.check_in_at).getTime()) / 1000),
                );
                const h = String(Math.floor(sec / 3600)).padStart(2, '0');
                const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
                const s = String(sec % 60).padStart(2, '0');
                return `${h}:${m}:${s}`;
              })()}
            </p>
          </div>
        ) : null}

        {!openRecord && workplaces.length > 0 ? (
          <SelectField
            value={wp?.id ?? ''}
            onChange={setSelectedWpId}
            options={workplaces.map((w) => ({
              value: w.id,
              label: w.name,
              sublabel: `${w.geofence_radius_m}m geofence`,
            }))}
            title="Choose Workplace"
          />
        ) : null}

        {wp ? (
          <InteractiveMap
            lat={wp.lat}
            lng={wp.lng}
            radiusM={wp.geofence_radius_m}
            userLat={coords?.lat}
            userLng={coords?.lng}
            heightClass="h-36"
          />
        ) : null}

        <div className="flex flex-col items-center justify-center py-3 text-center">
          <motion.button
            type="button"
            disabled={submitting}
            onClick={handleOrbTap}
            animate={
              within || openRecord
                ? { scale: [1, 1.03, 1], boxShadow: ['0 0 0 0 rgba(0,74,173,0.25)', '0 0 0 22px rgba(0,74,173,0)', '0 0 0 0 rgba(0,74,173,0)'] }
                : undefined
            }
            transition={{ repeat: Infinity, duration: 2.2 }}
            className={`flex h-36 w-36 flex-col items-center justify-center rounded-full text-white shadow-xl active:scale-95 cursor-pointer ${
              openRecord
                ? 'bg-emerald-600'
                : within
                  ? 'bg-primary'
                  : 'bg-amber-500'
            }`}
          >
            {openRecord ? (
              <>
                <CheckCircle2 className="h-10 w-10 mb-2" />
                <span className="text-xl font-bold">Check Out</span>
                <span className="text-xs opacity-85">
                  In since {openRecord.check_in_at.slice(11, 16)}
                </span>
              </>
            ) : (
              <>
                <MapPin className="h-10 w-10 mb-2" />
                <span className="text-xl font-bold">Check In</span>
                <span className="text-xs opacity-85">
                  {within ? 'Inside geofence' : 'Tap for options'}
                </span>
              </>
            )}
          </motion.button>

          <p className="mt-6 text-sm font-semibold text-muted-foreground max-w-[260px]">
            {openRecord
              ? `Currently clocked in at ${wp?.name ?? 'site'}.`
              : within
                ? `You're inside ${wp?.name}'s ${wp?.geofence_radius_m}m geofence.`
                : `Must be within ${wp?.geofence_radius_m ?? 100}m of ${wp?.name ?? 'the site'}, or use live photo check-in.`}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Button
          variant="outline"
          className="w-full"
          onClick={() => setCameraOpen(true)}
        >
          <Camera className="h-4 w-4" />
          Check in with Live Photo
        </Button>
      </div>

      {/* Outside Geofence / GPS Fallback Sheet */}
      <Drawer open={outsideOpen} onOpenChange={setOutsideOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-warning" />
              {gpsStatus === 'denied'
                ? 'Location Unavailable'
                : `You're ${distanceM ? formatDistance(distanceM) : 'outside'} from ${wp?.name}`}
            </DrawerTitle>
            <DrawerDescription>
              Retry GPS if you&apos;re at the entrance, or take a live photo check-in for supervisor approval.
            </DrawerDescription>
          </DrawerHeader>

          <DrawerFooter>
            <Button
              size="lg"
              className="w-full"
              onClick={() => {
                setOutsideOpen(false);
                setCameraOpen(true);
              }}
            >
              <Camera className="h-4 w-4" />
              Check in with Photo
            </Button>
            <Button
              variant="soft"
              size="lg"
              className="w-full"
              onClick={() => {
                setOutsideOpen(false);
                locate();
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Retry GPS Location
            </Button>
            {wp ? (
              <Button asChild variant="outline" size="lg" className="w-full">
                <a
                  href={getOsmDirectionsUrl(wp.lat, wp.lng, coords?.lat, coords?.lng)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Navigation className="h-4 w-4" />
                  Directions to Site
                </a>
              </Button>
            ) : null}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {cameraOpen && wp ? (
        <CameraCapture
          workplaceName={wp.name}
          memberName={session.fullName}
          lat={coords?.lat}
          lng={coords?.lng}
          accuracyM={coords?.acc}
          onCancel={() => setCameraOpen(false)}
          onCapture={(blob) => {
            setCameraOpen(false);
            void performCheckIn('photo', blob);
          }}
        />
      ) : null}
    </div>
  );
}
