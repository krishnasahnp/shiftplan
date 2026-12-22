import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { BottomNav } from '@/components/app/BottomNav';

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
}));

describe('BottomNav', () => {
  it('renders Supervisor tabs without Check in orb', () => {
    const { getByText, queryByText } = render(<BottomNav role="supervisor" unreadCount={3} />);
    expect(getByText('Dashboard')).toBeInTheDocument();
    expect(getByText('Teams')).toBeInTheDocument();
    expect(getByText('Roster')).toBeInTheDocument();
    expect(getByText('3')).toBeInTheDocument();
    expect(queryByText('Check in')).not.toBeInTheDocument();
  });

  it('renders Team Member tabs with raised Check in orb', () => {
    const { getByText, queryByText } = render(<BottomNav role="team_member" unreadCount={0} />);
    expect(getByText('Home')).toBeInTheDocument();
    expect(getByText('Check in')).toBeInTheDocument();
    expect(queryByText('Teams')).not.toBeInTheDocument();
  });
});
