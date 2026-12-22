'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Eye, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

export function ImpersonationBanner() {
  const router = useRouter();
  const [info, setInfo] = React.useState<{
    targetName: string;
    targetRole: string;
  } | null>(null);
  const [exiting, setExiting] = React.useState(false);

  React.useEffect(() => {
    const sync = () => {
      try {
        const imp = localStorage.getItem('shiftpilot_impersonator');
        const sess = localStorage.getItem('shiftpilot_session');
        if (imp && sess) {
          const parsed = JSON.parse(sess) as { fullName?: string; role?: string };
          setInfo({
            targetName: parsed.fullName || 'User',
            targetRole: (parsed.role || '').replace('_', ' '),
          });
        } else {
          setInfo(null);
        }
      } catch {
        setInfo(null);
      }
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('sp-impersonation-changed', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('sp-impersonation-changed', sync);
    };
  }, []);

  if (!info) return null;

  const handleExit = async () => {
    setExiting(true);
    try {
      const res = await fetch('/api/auth/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'exit' }),
      });
      const impRaw = localStorage.getItem('shiftpilot_impersonator');
      if (res.ok && impRaw) {
        localStorage.setItem('shiftpilot_session', impRaw);
        localStorage.removeItem('shiftpilot_impersonator');
        window.dispatchEvent(new CustomEvent('sp-impersonation-changed'));
        toast.success('Returned to Supervisor account');
        router.replace('/dashboard');
        router.refresh();
      } else {
        toast.error('Could not exit impersonation');
      }
    } finally {
      setExiting(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-black shadow-sm">
      <div className="flex items-center gap-1.5 min-w-0">
        <Eye className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          Impersonating {info.targetName} ({info.targetRole})
        </span>
      </div>
      <Button
        size="sm"
        variant="secondary"
        disabled={exiting}
        onClick={() => void handleExit()}
        className="h-7 shrink-0 rounded-lg bg-black px-2.5 text-[11px] font-bold text-white hover:bg-black/85"
      >
        <LogOut className="h-3 w-3" />
        {exiting ? 'Exiting...' : 'Exit to Supervisor'}
      </Button>
    </div>
  );
}
