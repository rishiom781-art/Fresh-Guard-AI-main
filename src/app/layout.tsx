import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth/auth-context';

export const metadata: Metadata = {
  title: 'FreshGuard AI — AI-Powered Quality Assurance for Fresh Delivery',
  description:
    'Next-generation quick-commerce produce quality inspection, smart packaging intelligence, virtual IoT delivery telemetry, and live risk monitoring platform.',
  icons: {
    icon: '/favicon.ico',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col bg-[#f6f8f7] text-slate-900 antialiased selection:bg-emerald-200 selection:text-emerald-950">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
