'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  PoundSterling,
  FileSpreadsheet,
  Flag,
  Settings,
  KeyRound,
  LogOut,
  ChevronRight,
  Download,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { useClientSession } from '@/lib/auth/use-session';
import { AppHeader } from '@/components/app/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function MorePage() {
  const { session } = useClientSession();
  const router = useRouter();

  if (!session) return null;

  const isSupervisor = session.role === 'supervisor';
  const isMember = session.role === 'team_member';

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    localStorage.removeItem('shiftpilot_session');
    await db.delete();
    await db.open();
    toast.success('Signed out');
    router.replace('/login');
  };

  const links = [
    {
      href: '/more/finance',
      label: 'Finance Dashboard',
      sub: isSupervisor
        ? 'Revenue, margin, invoices & requests'
        : isMember
          ? 'Earnings, payouts, requests & statements'
          : 'Site hours, charts & client statements',
      icon: PoundSterling,
    },
    ...(!isMember
      ? [
          { href: '/more/workplaces', label: 'Workplaces', sub: isSupervisor ? 'Sites, geofences & managers' : 'Manage your workplace & team', icon: Building2 },
        ]
      : []),
    ...(isSupervisor
      ? [
          { href: '/more/payroll', label: 'Payroll', sub: 'Pay runs, adjustments & status', icon: PoundSterling },
          { href: '/more/review', label: 'Attendance Review', sub: 'Approve photo & flagged check-ins', icon: Flag },
        ]
      : []),
    ...(isMember
      ? [{ href: '/more/earnings', label: 'My Earnings', sub: 'Hours, payslips & pay status', icon: PoundSterling }]
      : [{ href: '/more/reports', label: 'Reports & Exports', sub: 'PDF / XLSX / CSV & email', icon: FileSpreadsheet }]),
    { href: '/more/profile', label: 'My Profile', sub: 'Name, email & avatar', icon: User },
    { href: '/more/profile/change-pin', label: 'Change PIN', sub: 'Update your 4-digit PIN', icon: KeyRound },
    { href: '/more/settings', label: 'App Settings', sub: 'Theme, notifications & offline sync', icon: Settings },
    { href: '/install', label: 'Install App', sub: 'Add to Home Screen guide', icon: Download },
  ];

  return (
    <div>
      <AppHeader title="More" />

      <div className="space-y-4 p-4">
        <Link href="/more/profile" className="block">
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3.5">
                <Avatar className="h-13 w-13 text-base">
                  <AvatarFallback>
                    {session.fullName
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-base font-bold">{session.fullName}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{session.phone}</p>
                  <Badge variant="soft" className="mt-1 capitalize">
                    {session.role.replace('_', ' ')}
                  </Badge>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </CardContent>
          </Card>
        </Link>

        <Card>
          <CardContent className="divide-y divide-border/60 p-0">
            {links.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between px-4 py-3.5 transition-colors hover:bg-muted/40"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">{item.label}</p>
                      <p className="text-xs text-muted-foreground">{item.sub}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              );
            })}
          </CardContent>
        </Card>

        <Button
          variant="outline"
          size="lg"
          className="w-full text-danger border-danger/30 hover:bg-danger/10"
          onClick={handleLogout}
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </div>
    </div>
  );
}
