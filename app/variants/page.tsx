'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function VariantsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/products');
  }, [router]);

  return (
    <div className="bg-surface border border-outline-variant rounded-md p-8 text-center text-[13px] text-on-surface-variant">
      Đang chuyển sang Danh mục sản phẩm (quản lý phiên bản theo size, kích thước &amp; chất liệu trong từng sản phẩm)...
    </div>
  );
}
