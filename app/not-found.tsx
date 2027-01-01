import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="bg-surface border border-outline-variant rounded-md p-10 text-center space-y-3 max-w-lg mx-auto my-8">
      <div className="font-mono text-[12px] font-semibold uppercase tracking-wider text-primary">
        404
      </div>
      <h1 className="font-display font-bold text-[22px] text-on-surface">
        Không tìm thấy trang yêu cầu
      </h1>
      <p className="text-[13px] text-on-surface-variant">
        Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi trong VA Product Hub.
      </p>
      <div className="pt-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay về Tổng quan
        </Link>
      </div>
    </div>
  );
}
