'use client';

import { AlertCircle, AlertTriangle, Ban, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type {
  MediaApprovalStatus,
  ProductStatus,
  UserStatus,
  VerificationStatus,
} from '@/lib/types';

export function ProductStatusBadge({ status, title }: { status: ProductStatus; title?: string }) {
  if (status === 'ready') {
    return (
      <span
        role="status"
        title={title}
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[12px] leading-[14px] font-semibold tracking-[0.2px] whitespace-nowrap"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Sẵn sàng kinh doanh</span>
      </span>
    );
  }
  if (status === 'missing_actual') {
    return (
      <span
        role="status"
        title={title || 'Thiếu hình ảnh thực tế bên ngoài'}
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-700 text-white text-[12px] leading-[14px] font-semibold tracking-[0.2px] whitespace-nowrap"
      >
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Thiếu hình ảnh thực tế</span>
      </span>
    );
  }
  return (
    <span
      role="status"
      title={title}
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-error text-on-error text-[12px] leading-[14px] font-semibold tracking-[0.2px] whitespace-nowrap"
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Thiếu thông tin sản phẩm</span>
    </span>
  );
}

export function StockStatusBadge({
  tone,
  label,
}: {
  tone: 'emerald' | 'amber' | 'error';
  label: string;
}) {
  if (tone === 'emerald') {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[12px] leading-[14px] font-semibold whitespace-nowrap"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (tone === 'amber') {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-700 text-white text-[12px] leading-[14px] font-semibold whitespace-nowrap"
      >
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span
      role="status"
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-error text-on-error text-[12px] leading-[14px] font-semibold whitespace-nowrap"
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function UserStatusBadge({ status }: { status: UserStatus }) {
  if (status === 'active') {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[12px] leading-[14px] font-semibold whitespace-nowrap"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Đang hoạt động</span>
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-700 text-white text-[12px] leading-[14px] font-semibold whitespace-nowrap"
      >
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Chờ kích hoạt</span>
      </span>
    );
  }
  return (
    <span
      role="status"
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-error text-on-error text-[12px] leading-[14px] font-semibold whitespace-nowrap"
    >
      <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Đã tạm khóa</span>
    </span>
  );
}

export function PhotoReviewStatusText({
  status,
  note,
  compact = false,
}: {
  status: VerificationStatus;
  note?: string;
  compact?: boolean;
}) {
  if (status === 'approved') {
    return (
      <span
        title={note || 'Hình ảnh thực tế đã được quản lý phê duyệt'}
        className={`inline-flex items-center gap-1 text-emerald-700 font-semibold whitespace-nowrap ${
          compact ? 'text-[11px]' : 'text-[12px]'
        }`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Đã duyệt ảnh</span>
      </span>
    );
  }
  if (status === 'revision') {
    return (
      <span
        title={note || 'Hình ảnh bị từ chối — cần chụp hoặc tải lại'}
        className={`inline-flex items-center gap-1 text-error font-semibold whitespace-nowrap ${
          compact ? 'text-[11px]' : 'text-[12px]'
        }`}
      >
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Ảnh bị từ chối</span>
      </span>
    );
  }
  return (
    <span
      title={note || 'Đang chờ quản lý duyệt hình ảnh'}
      className={`inline-flex items-center gap-1 text-amber-700 font-semibold whitespace-nowrap ${
        compact ? 'text-[11px]' : 'text-[12px]'
      }`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Chờ duyệt ảnh</span>
    </span>
  );
}

export function MediaApprovalStatusText({
  status,
  note,
  compact = false,
}: {
  status: MediaApprovalStatus;
  note?: string;
  compact?: boolean;
}) {
  if (status === 'approved') {
    return (
      <span
        title={note || 'Đã duyệt'}
        className={`inline-flex items-center gap-1 text-emerald-700 font-semibold whitespace-nowrap ${
          compact ? 'text-[11px]' : 'text-[12px]'
        }`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Đã duyệt</span>
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span
        title={note || 'Bị từ chối'}
        className={`inline-flex items-center gap-1 text-error font-semibold whitespace-nowrap ${
          compact ? 'text-[11px]' : 'text-[12px]'
        }`}
      >
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Bị từ chối</span>
      </span>
    );
  }
  return (
    <span
      title={note || 'Đang chờ duyệt'}
      className={`inline-flex items-center gap-1 text-amber-700 font-semibold whitespace-nowrap ${
        compact ? 'text-[11px]' : 'text-[12px]'
      }`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Chờ duyệt</span>
    </span>
  );
}
