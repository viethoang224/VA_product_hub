import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Van Anh — Interior & Design',
    short_name: 'Van Anh',
    description:
      'Hệ thống quản trị sản phẩm (PIM), thư viện Media & 3D Workspace, tra cứu Showroom và báo giá BOQ — Van Anh Interior & Design.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: '#f7f9fe',
    theme_color: '#0a1128',
    lang: 'vi',
    dir: 'ltr',
    categories: ['business', 'productivity'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Danh mục sản phẩm',
        short_name: 'Sản phẩm',
        url: '/products',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Kho lưu trữ Media',
        short_name: 'Media',
        url: '/media',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Duyệt & Đồng bộ mẫu',
        short_name: 'Duyệt mẫu',
        url: '/media/review',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Dự án & Báo giá BOQ',
        short_name: 'Dự án BOQ',
        url: '/projects',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
