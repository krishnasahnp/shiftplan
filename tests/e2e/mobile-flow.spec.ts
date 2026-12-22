import { test, expect, type Page } from '@playwright/test';

async function loginWithPhoneAndPin(page: Page, phone: string, pin: string) {
  await page.locator('#login-phone').fill(phone);
  for (const digit of pin.split('')) {
    await page.getByRole('button', { name: digit, exact: true }).click();
  }
}

test.describe('ShiftPilot Mobile E2E', () => {
  test('Supervisor flow: Onboarding -> Login -> Dashboard -> Teams -> Roster -> Payroll', async ({
    page,
  }) => {
    await page.goto('/onboarding');
    await expect(page.getByText('All your workplaces in one place')).toBeVisible();
    await page.getByRole('button', { name: 'Skip' }).click();

    await expect(page).toHaveURL(/\/login/);
    await loginWithPhoneAndPin(page, '7879920582', '8055');

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('heading', { name: 'Operations Command' })).toBeVisible();

    // Navigate to Teams
    await page.getByRole('link', { name: 'Teams' }).click();
    await expect(page).toHaveURL(/\/teams/);
    await expect(page.getByText('Alex Rivera')).toBeVisible();

    // Navigate to Roster & Kanban
    await page.getByRole('link', { name: 'Roster' }).click();
    await expect(page).toHaveURL(/\/roster/);
    await page.getByRole('radio', { name: 'Kanban' }).click();
    await expect(page.getByText('Restock visitor badges at Reception')).toBeVisible();

    // Navigate to More -> Payroll
    await page.getByRole('link', { name: 'More' }).click();
    await page.getByRole('link', { name: /Payroll/i }).click();
    await expect(page).toHaveURL(/\/more\/payroll/);
    await expect(page.getByText('Total Net Payroll')).toBeVisible();
  });

  test('Workplace Manager flow: Login -> Site Command -> Rate privacy enforced', async ({
    page,
  }) => {
    await page.goto('/login');
    await loginWithPhoneAndPin(page, '07700900002', '2589');

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('heading', { name: 'Site Command' })).toBeVisible();
    await expect(page.getByText('Labour Cost')).not.toBeVisible();
    await expect(page.getByText('Est. Margin')).not.toBeVisible();

    // Reports page should enforce hours-only for managers
    await page.getByRole('link', { name: 'More' }).click();
    await page.getByRole('link', { name: /Reports & Exports/i }).click();
    await expect(page).toHaveURL(/\/more\/reports/);
    await expect(
      page.getByText('Hours-only report (rates hidden for non-supervisors)'),
    ).toBeVisible();
  });

  test('Team Member flow: Login -> Home -> Check-in screen -> Earnings', async ({
    page,
  }) => {
    await page.goto('/login');
    await loginWithPhoneAndPin(page, '07700900003', '7391');

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('heading', { name: /Hi, Alex/i })).toBeVisible();

    // Open Check-in screen via raised bottom nav button
    await page.getByRole('link', { name: 'Check in' }).last().click();
    await expect(page).toHaveURL(/\/checkin/);
    await expect(page.getByRole('button', { name: /Check in with Live Photo/i })).toBeVisible();

    // Open Earnings
    await page.goto('/more/earnings');
    await expect(page.getByRole('heading', { name: 'My Earnings' })).toBeVisible();
  });
});
