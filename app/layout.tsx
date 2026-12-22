import type { Metadata, Viewport } from 'next';
import { Urbanist } from 'next/font/google';
import { Providers } from '@/components/app/Providers';
import { MobileFrame } from '@/components/app/MobileFrame';
import './globals.css';

const urbanist = Urbanist({
  subsets: ['latin'],
  variable: '--font-urbanist',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#004aad' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

export const metadata: Metadata = {
  title: 'ShiftPlan — Workforce, Attendance & Payroll',
  applicationName: 'ShiftPlan',
  description: 'Mobile-first workforce management, geofenced attendance, rosters, and payroll.',
  appleWebApp: {
    capable: true,
    title: 'ShiftPlan',
    statusBarStyle: 'black-translucent',
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon-180.png',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={urbanist.variable} suppressHydrationWarning>
      <body className="antialiased">
        <Providers>
          <MobileFrame>{children}</MobileFrame>
        </Providers>
      </body>
    </html>
  );
}
