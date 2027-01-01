import type { Metadata } from 'next';
import { AppFrame } from '@/components/AppFrame';
import './globals.css';

export const metadata: Metadata = {
  title: 'VA Product Hub — PIM & Media Management',
  description:
    'Nền tảng quản trị dữ liệu sản phẩm (PIM), thư viện Media & 3D Workspace, dự án BOQ và báo giá nội thất decor.',
  openGraph: {
    title: 'VA Product Hub — PIM & Media Management',
    description:
      'Nền tảng quản trị dữ liệu sản phẩm (PIM), thư viện Media & 3D Workspace, dự án BOQ và báo giá nội thất decor.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'VA Product Hub — PIM & Media Management',
    description:
      'Nền tảng quản trị dữ liệu sản phẩm (PIM), thư viện Media & 3D Workspace, dự án BOQ và báo giá nội thất decor.',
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
