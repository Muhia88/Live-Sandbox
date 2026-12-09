import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Infinira Live Sandbox — "Innervate" Enterprise Workflow Engine',
  description:
    "Test Infinira's AI-native workflow engine live in your browser. Parse messy invoices, catch SLA anomalies, and auto-route enterprise inquiries in milliseconds.",
  metadataBase: new URL('https://infinira.org'),
  alternates: {
    canonical: '/sandbox',
  },
  openGraph: {
    title: 'Infinira Live Sandbox — Innervate Enterprise Data in Milliseconds',
    description:
      'Try-before-you-buy enterprise workflow sandbox: automated invoice fraud detection, real-time SLA anomaly scoring, and instant ticket routing.',
    type: 'website',
    url: 'https://infinira.org/sandbox',
    siteName: 'Infinira',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Infinira Live Sandbox — Innervate Enterprise Data in Milliseconds',
    description:
      'Try-before-you-buy enterprise workflow sandbox: automated invoice fraud detection, real-time SLA anomaly scoring, and instant ticket routing.',
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Infinira Live Sandbox',
  url: 'https://infinira.org/sandbox',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'All',
  description:
    'Interactive enterprise workflow sandbox to normalize unstructured invoices, detect real-time SLA anomalies, and auto-route enterprise inquiries in milliseconds.',
  publisher: {
    '@type': 'Organization',
    name: 'Infinira',
    url: 'https://infinira.org/',
    email: 'hello@infinira.org',
  },
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#060913] text-[#F8FAFC] font-sans antialiased selection:bg-cyan-500/30 selection:text-cyan-100"
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
