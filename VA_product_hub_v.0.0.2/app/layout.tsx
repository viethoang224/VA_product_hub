import type { Metadata, Viewport } from 'next';
import { AppFrame } from '@/components/AppFrame';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0a1128',
};

const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : 'http://localhost:3000');

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: 'Van Anh — Interior & Design',
  title: 'Van Anh — Interior & Design | VA Product Hub',
  description:
    'Nền tảng quản trị dữ liệu sản phẩm (PIM), thư viện Media & 3D Workspace, dự án BOQ và báo giá nội thất decor Van Anh Interior & Design.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Van Anh',
    statusBarStyle: 'default',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/favicon-48.png', sizes: '48x48', type: 'image/png' },
      { url: '/icons/favicon-96.png', sizes: '96x96', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/favicon.ico'],
    apple: [
      { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'Van Anh — Interior & Design | VA Product Hub',
    description:
      'Nền tảng quản trị dữ liệu sản phẩm (PIM), thư viện Media & 3D Workspace, dự án BOQ và báo giá nội thất decor.',
    type: 'website',
    images: [
      {
        url: '/brand/van-anh-brand.jpg',
        width: 1536,
        height: 1024,
        alt: 'Van Anh — Interior & Design',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Van Anh — Interior & Design | VA Product Hub',
    description:
      'Nền tảng quản trị dữ liệu sản phẩm (PIM), thư viện Media & 3D Workspace, dự án BOQ và báo giá nội thất decor.',
    images: ['/brand/van-anh-brand.jpg'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Commissioner:wght@400;500;600;700&family=Red+Hat+Display:wght@600;700&family=Reddit+Mono:wght@400;500;600&display=swap"
        />
      </head>
      <body className="bg-surface-container-low text-on-surface font-body antialiased" suppressHydrationWarning>
        <AppFrame>{children}</AppFrame>
      </body>
    </html>
  );
}
