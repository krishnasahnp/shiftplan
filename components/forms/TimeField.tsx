'use client';
import * as React from 'react';
import { Clock } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerFooter } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface TimeFieldProps {
  value: string; // HH:mm
  onChange: (val: string) => void;
  label?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

export function TimeField({ value = '09:00', onChange, label = 'Select Time' }: TimeFieldProps) {
  const [open, setOpen] = React.useState(false);
  const [hh, mm] = value.split(':');
  const [selH, setSelH] = React.useState(hh || '09');
  const [selM, setSelM] = React.useState(mm || '00');

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      const [h, m] = value.split(':');
      if (h) setSelH(h);
      if (m) setSelM(m);
    }
    setOpen(nextOpen);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => handleOpenChange(true)}
        className="flex h-14 w-full items-center justify-between rounded-2xl border border-input bg-card px-4 text-base font-semibold tabular-nums cursor-pointer"
      >
        <span>{value}</span>
        <Clock className="h-5 w-5 text-muted-foreground" />
      </button>

      <Drawer open={open} onOpenChange={handleOpenChange}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{label}</DrawerTitle>
          </DrawerHeader>
          <div className="my-4 grid grid-cols-2 gap-3">
            <div className="max-h-52 overflow-y-auto rounded-2xl bg-muted p-2 snap-y">
              {HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setSelH(h)}
                  className={cn(
                    'flex h-10 w-full snap-center items-center justify-center rounded-xl text-base font-bold tabular-nums cursor-pointer',
                    selH === h ? 'bg-primary text-white' : 'text-foreground hover:bg-card',
                  )}
                >
                  {h}
                </button>
              ))}
            </div>
            <div className="max-h-52 overflow-y-auto rounded-2xl bg-muted p-2 snap-y">
              {MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelM(m)}
                  className={cn(
                    'flex h-10 w-full snap-center items-center justify-center rounded-xl text-base font-bold tabular-nums cursor-pointer',
                    selM === m ? 'bg-primary text-white' : 'text-foreground hover:bg-card',
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <DrawerFooter>
            <Button
              size="lg"
              className="w-full"
              onClick={() => {
                onChange(`${selH}:${selM}`);
                setOpen(false);
              }}
            >
              Confirm {selH}:{selM}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
