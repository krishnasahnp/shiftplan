'use client';
import * as React from 'react';
import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import { Building2, MapPin, Plus, ChevronRight, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { useClientSession } from '@/lib/auth/use-session';
import { AppHeader } from '@/components/app/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MapPinField } from '@/components/forms/MapPinField';
import { PhoneField } from '@/components/forms/PhoneField';
import { SelectField } from '@/components/forms/SelectField';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';
import {
  ShareLoginDrawer,
  type ShareLoginPayload,
} from '@/components/features/ShareLoginDrawer';

export default function WorkplacesPage() {
  const { session } = useClientSession();
  const isSupervisor = session?.role === 'supervisor';
  const [open, setOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<{ id: string; name: string } | null>(null);
  const [shareData, setShareData] = React.useState<ShareLoginPayload | null>(null);
  const [shareOpen, setShareOpen] = React.useState(false);

  const [name, setName] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [geo, setGeo] = React.useState({ lat: 51.5074, lng: -0.1278, radiusM: 100 });
  const [tz, setTz] = React.useState('Europe/London');
  const [contactName, setContactName] = React.useState('');
  const [contactPhone, setContactPhone] = React.useState('+44');

  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const wpMembers = useLiveQuery(() => db.workplace_members.toArray(), []) ?? [];
  const mgrLinks = useLiveQuery(() => db.workplace_managers.toArray(), []) ?? [];

  const visibleWorkplaces = isSupervisor
    ? workplaces
    : workplaces.filter((w) =>
        mgrLinks.some((l) => l.workplace_id === w.id && l.user_id === session?.userId),
      );

  const handleCreate = async () => {
    if (!name.trim()) {
      toast.error('Workplace name is required');
      return;
    }
    const id = crypto.randomUUID();
    const wpPayload = {
      id,
      org_id: session!.orgId,
      name: name.trim(),
      address: address.trim() || null,
      lat: geo.lat,
      lng: geo.lng,
      geofence_radius_m: geo.radiusM,
      timezone: tz,
      contact_name: contactName.trim() || null,
      contact_phone_e164: contactPhone.length > 5 ? contactPhone : null,
      color: '#004aad',
      archived_at: null,
      updated_at: new Date().toISOString(),
    };
    await db.workplaces.put(wpPayload);
    void enqueueOp('workplace.upsert', wpPayload);

    if (contactName.trim() && contactPhone.length >= 8) {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: contactName.trim(),
          phone: contactPhone,
          role: 'workplace_manager',
          workplaceIds: [id],
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setShareData({
          fullName: contactName.trim(),
          phoneE164: d.phoneE164,
          pinPlain: d.pinPlain,
        });
        setShareOpen(true);
      }
    }

    setOpen(false);
    setName('');
    setAddress('');
    setContactName('');
    setContactPhone('+44');
    toast.success('Workplace created');
  };

  const handleDeleteWorkplace = async () => {
    if (!deleteTarget || !isSupervisor) return;
    const wid = deleteTarget.id;
    await Promise.all([
      db.workplaces.delete(wid),
      db.workplace_members.where('workplace_id').equals(wid).delete(),
      db.shifts.where('workplace_id').equals(wid).delete(),
      db.tasks.where('workplace_id').equals(wid).delete(),
    ]);
    void enqueueOp('workplace.delete', { id: wid });
    toast.success(`Deleted ${deleteTarget.name}`);
    setDeleteTarget(null);
  };

  return (
    <div>
      <AppHeader
        title="Workplaces"
        subtitle={`${visibleWorkplaces.length} active site${visibleWorkplaces.length === 1 ? '' : 's'}`}
        backHref="/more"
        rightSlot={
          isSupervisor ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Site
            </Button>
          ) : null
        }
      />

      <div className="space-y-3 p-4">
        {visibleWorkplaces.map((w) => {
          const count = wpMembers.filter((m) => m.workplace_id === w.id).length;
          const handleDeleteWorkplace = async () => {
    if (!deleteTarget || !isSupervisor) return;
    const wid = deleteTarget.id;
    await Promise.all([
      db.workplaces.delete(wid),
      db.workplace_members.where('workplace_id').equals(wid).delete(),
      db.shifts.where('workplace_id').equals(wid).delete(),
      db.tasks.where('workplace_id').equals(wid).delete(),
    ]);
    void enqueueOp('workplace.delete', { id: wid });
    toast.success(`Deleted ${deleteTarget.name}`);
    setDeleteTarget(null);
  };

  return (
            <Link key={w.id} href={`/more/workplaces/view?id=${w.id}`} className="block">
              <Card className="transition-transform active:scale-[0.99]">
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white font-bold text-lg"
                      style={{ backgroundColor: w.color || '#004aad' }}
                    >
                      {w.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold">{w.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {w.address || 'No address set'}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <Badge variant="soft">
                          <MapPin className="h-3 w-3" />
                          {w.geofence_radius_m}m
                        </Badge>
                        <Badge variant="secondary">{count} staff</Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isSupervisor ? (
                      <button
                        type="button"
                        aria-label={`Delete ${w.name}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setDeleteTarget({ id: w.id, name: w.name });
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-danger/10 hover:text-danger transition cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                    <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Drawer open={Boolean(deleteTarget)} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <DrawerContent className="h-auto max-h-[45dvh]">
          <DrawerHeader>
            <DrawerTitle className="text-danger">Delete {deleteTarget?.name}?</DrawerTitle>
          </DrawerHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently remove this workplace and its shifts and tasks from the database.
          </p>
          <DrawerFooter>
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => void handleDeleteWorkplace()}>
                <Trash2 className="h-4 w-4" />
                Delete Site
              </Button>
            </div>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              New Workplace
            </DrawerTitle>
            <DrawerDescription>
              Set the site address, geofence radius, and main manager contact.
            </DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Workplace Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Canary Wharf Tower"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="1 Canada Square, London E14 5AB"
              />
            </div>

            <MapPinField
              lat={geo.lat}
              lng={geo.lng}
              radiusM={geo.radiusM}
              onChange={setGeo}
              onAddressSelect={setAddress}
            />

            <div className="space-y-1.5">
              <Label>Timezone</Label>
              <SelectField
                value={tz}
                onChange={setTz}
                options={[
                  { value: 'Europe/London', label: 'Europe/London (UK)' },
                  { value: 'Europe/Dublin', label: 'Europe/Dublin' },
                  { value: 'UTC', label: 'UTC' },
                ]}
              />
            </div>

            <div className="rounded-2xl border border-border p-3.5 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Main Contact (creates Workplace Manager login)
              </p>
              <Input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Manager full name"
              />
              <PhoneField value={contactPhone} onChange={setContactPhone} />
            </div>
          </div>

          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={handleCreate}>
              Create Workplace
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <ShareLoginDrawer open={shareOpen} onOpenChange={setShareOpen} data={shareData} />
    </div>
  );
}
