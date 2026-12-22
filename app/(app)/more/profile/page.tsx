'use client';
import * as React from 'react';
import { toast } from 'sonner';
import { useClientSession } from '@/lib/auth/use-session';
import { AppHeader } from '@/components/app/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

export default function ProfilePage() {
  const { session } = useClientSession();
  const [nameDraft, setNameDraft] = React.useState<string | null>(null);
  const [email, setEmail] = React.useState('');

  if (!session) return null;

  const name = nameDraft ?? session.fullName;

  const save = () => {
    const next = { ...session, fullName: name.trim() || session.fullName };
    localStorage.setItem('shiftpilot_session', JSON.stringify(next));
    toast.success('Profile updated');
  };

  return (
    <div>
      <AppHeader title="My Profile" backHref="/more" />
      <div className="space-y-4 p-4">
        <Card>
          <CardContent className="p-4 space-y-4">
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input value={name} onChange={(e) => setNameDraft(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Email (optional)</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Mobile Number (managed by supervisor)</Label>
              <Input value={session.phone} disabled className="opacity-70 tabular-nums" />
            </div>
            <Button size="lg" className="w-full" onClick={save}>
              Save Profile
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
