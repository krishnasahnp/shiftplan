'use client';
import { Copy, Mail, MessageCircle, Share2, ShieldAlert, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';

export interface ShareLoginPayload {
  fullName: string;
  phoneE164: string;
  pinPlain: string;
}

interface ShareLoginDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: ShareLoginPayload | null;
}

export function ShareLoginDrawer({ open, onOpenChange, data }: ShareLoginDrawerProps) {
  if (!data) return null;

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://shiftpilot.app';
  const loginLink = `${appUrl}/login?phone=${encodeURIComponent(data.phoneE164)}`;
  const message = `Hi ${data.fullName} 👋\nYou've been added to ShiftPilot.\n\nOpen: ${loginLink}\nPhone: ${data.phoneE164}\nPIN: ${data.pinPlain}\n\nInstall the app from your browser menu ("Add to Home Screen"). You'll set your own PIN on first login.`;
  const digits = data.phoneE164.replace(/\D/g, '');

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Your ShiftPilot login', text: message });
      } catch {
        // User cancelled share sheet
      }
    } else {
      await navigator.clipboard.writeText(message);
      toast.success('Login details copied to clipboard');
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message);
    toast.success('Copied login message');
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Share Login Details</DrawerTitle>
          <DrawerDescription>
            Send {data.fullName} their phone &amp; temporary 4-digit PIN.
          </DrawerDescription>
        </DrawerHeader>

        <div className="my-3 rounded-2xl border border-border bg-muted/60 p-4 text-sm space-y-2">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Phone</span>
            <span className="font-bold tabular-nums">{data.phoneE164}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Temporary PIN</span>
            <span className="rounded-lg bg-primary-soft px-2.5 py-0.5 text-base font-bold text-primary tabular-nums">
              {data.pinPlain}
            </span>
          </div>
        </div>

        <div className="mb-4 flex items-start gap-2 rounded-2xl bg-amber-500/10 p-3 text-xs font-medium text-amber-800 dark:text-amber-300">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            This PIN is shown once and never stored in plain text. Anyone with this message can log in until the user changes it on first login.
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Button onClick={handleNativeShare} className="col-span-2" size="lg">
            <Share2 className="h-4 w-4" />
            Share via Apps (WhatsApp, IG, Mail...)
          </Button>
          <Button asChild variant="outline">
            <a
              href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              WhatsApp
            </a>
          </Button>
          <Button asChild variant="outline">
            <a href={`sms:${data.phoneE164}?&body=${encodeURIComponent(message)}`}>
              <Smartphone className="h-4 w-4 text-primary" />
              SMS
            </a>
          </Button>
          <Button asChild variant="outline">
            <a
              href={`mailto:?subject=${encodeURIComponent('Your ShiftPilot Login')}&body=${encodeURIComponent(message)}`}
            >
              <Mail className="h-4 w-4" />
              Email
            </a>
          </Button>
          <Button variant="soft" onClick={handleCopy}>
            <Copy className="h-4 w-4" />
            Copy
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
