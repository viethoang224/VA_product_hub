'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  ArrowRight,
  ArrowLeftRight,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { ProductStatusBadge } from '@/components/StatusBadge';
import { FallbackImage } from '@/components/FallbackImage';
import type { ProductStatus } from '@/lib/types';

export default function DataQualityPage() {
  const products = useHubSelector((s) => s.products);
  const { pushToast } = useHubActions();
  const [tab, setTab] = useState<'quality' | 'io'>('quality');
  const [issueFilter, setIssueFilter] = useState<'ALL' | ProductStatus>('ALL');
  const [scanning, setScanning] = useState(false);

  const { avgCompleteness, readyCount, missingActual, missingInfo, groups } = useMemo(() => {
    const total = Math.max(1, products.length);
    let sumComp = 0;
    let ready = 0;
    let mActual = 0;
    let mInfo = 0;
    let core = 0;
    let cost = 0;
    let actual = 0;
    let model3D = 0;

    for (let i = 0; i < products.length; i += 1) {
      const p = products[i];
      sumComp += p.completeness;
      if (p.status === 'ready') ready += 1;
      else if (p.status === 'missing_actual') mActual += 1;
      else mInfo += 1;

      if (p.name && p.dimensions && p.material) core += 1;
      if (p.retailPrice > 0 && p.costItems.every((c) => c.amount > 0)) cost += 1;
      if (Boolean(p.actualImage) || p.verificationStatus === 'approved') actual += 1;
      if (p.has3D) model3D += 1;
    }

    return {
      avgCompleteness: Math.round(sumComp / total),
      readyCount: ready,
      missingActual: mActual,
      missingInfo: mInfo,
      groups: [
        { label: 'Thông số cơ bản (Tên, Kích thước, Chất liệu)', pct: Math.round((core / total) * 100), count: core },
        { label: 'Cấu phần giá thành & Giá bán lẻ', pct: Math.round((cost / total) * 100), count: cost },
        { label: 'Hình ảnh thực tế tại xưởng / showroom', pct: Math.round((actual / total) * 100), count: actual },
        { label: 'Mô hình 3D Workspace (.GLB)', pct: Math.round((model3D / total) * 100), count: model3D },
      ],
    };
  }, [products]);

  const issues = useMemo(() => {
    return products
      .filter((p) => p.status !== 'ready')
      .filter((p) => (issueFilter === 'ALL' ? true : p.status === issueFilter));
  }, [products, issueFilter]);

  const handleRescan = () => {
    setScanning(true);
    window.setTimeout(() => {
      setScanning(false);
      pushToast(`Đã quét hoàn tất ${products.length} SKU: phát hiện ${missingActual + missingInfo} hồ sơ cần bổ sung.`);
    }, 550);
  };

  return (
    <div className="space-y-5 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-[20px] sm:text-[24px] text-on-surface tracking-tight">
            Chất lượng dữ liệu (Data Quality)
          </h1>
          <p className="text-[13px] text-on-surface-variant mt-0.5">
            Đánh giá độ hoàn thiện hồ sơ sản phẩm theo quy tắc Business Ready và xử lý nhanh các SKU còn thiếu.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRescan}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
        >
          <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
          Quét lại dữ liệu
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-outline-variant pb-3">
        <button
          type="button"
          onClick={() => setTab('quality')}
          className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-md text-[13px] font-semibold ${
            tab === 'quality'
              ? 'bg-primary text-on-primary'
              : 'bg-surface border border-outline-variant text-on-surface-variant'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Báo cáo chất lượng
        </button>
        <button
          type="button"
          onClick={() => setTab('io')}
          className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-md text-[13px] font-semibold ${
            tab === 'io'
              ? 'bg-primary text-on-primary'
              : 'bg-surface border border-outline-variant text-on-surface-variant'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4" />
          Nhập / Xuất nhanh
        </button>
      </div>

      {tab === 'quality' ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="bg-surface border border-outline-variant rounded-md p-4">
              <div className="text-[11px] font-semibold uppercase text-on-surface-variant">Điểm hoàn thiện TB</div>
              <div className="font-display font-bold text-[28px] text-primary mt-1 tabular-nums">{avgCompleteness}%</div>
            </div>
            <div className="bg-surface border border-outline-variant rounded-md p-4">
              <div className="text-[11px] font-semibold uppercase text-on-surface-variant">Đạt Business Ready</div>
              <div className="font-display font-bold text-[28px] text-emerald-700 mt-1 tabular-nums">{readyCount} SKU</div>
            </div>
            <div className="bg-surface border border-outline-variant rounded-md p-4">
              <div className="text-[11px] font-semibold uppercase text-on-surface-variant flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700" /> Thiếu ảnh thực tế
              </div>
              <div className="font-display font-bold text-[28px] text-amber-700 mt-1 tabular-nums">{missingActual}</div>
            </div>
            <div className="bg-surface border border-outline-variant rounded-md p-4">
              <div className="text-[11px] font-semibold uppercase text-on-surface-variant flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 text-error" /> Thiếu thông tin
              </div>
              <div className="font-display font-bold text-[28px] text-error mt-1 tabular-nums">{missingInfo}</div>
            </div>
          </div>

          {/* Completeness Breakdown */}
          <div className="bg-surface border border-outline-variant rounded-md p-5 space-y-4">
            <h2 className="font-display font-bold text-[16px]">Tỷ lệ đầy đủ theo nhóm thuộc tính</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groups.map((g) => (
                <div key={g.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-medium text-on-surface">{g.label}</span>
                    <span className="font-mono font-semibold text-primary tabular-nums">
                      {g.pct}% ({g.count}/{products.length})
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        g.pct >= 90 ? 'bg-emerald-700' : g.pct >= 70 ? 'bg-primary' : 'bg-amber-600'
                      }`}
                      style={{ width: `${g.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Issues Table */}
          <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-[15px]">
                Danh sách SKU cần bổ sung ({issues.length})
              </h2>
              <div className="flex gap-1.5">
                {[
                  { key: 'ALL', label: 'Tất cả lỗi' },
                  { key: 'missing_actual', label: 'Thiếu ảnh thực tế' },
                  { key: 'missing_info', label: 'Thiếu thông tin' },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setIssueFilter(f.key as typeof issueFilter)}
                    className={`h-7 px-2.5 rounded text-[12px] font-medium ${
                      issueFilter === f.key
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse text-[13px]">
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant text-[11px] font-semibold uppercase text-on-surface-variant">
                    <th className="px-5 py-2.5">Sản phẩm</th>
                    <th className="px-4 py-2.5">Mô tả vấn đề</th>
                    <th className="px-4 py-2.5">Hoàn thiện</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-5 py-2.5 text-right">Xử lý</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {issues.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-emerald-700 font-medium">
                        Tất cả sản phẩm đều đạt chuẩn Business Ready.
                      </td>
                    </tr>
                  ) : (
                    issues.map((p) => (
                      <tr key={p.id}>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <FallbackImage src={p.image} alt={p.name} className="w-9 h-9 rounded object-cover border border-outline-variant shrink-0" />
                            <div>
                              <div className="font-semibold text-on-surface">{p.name}</div>
                              <div className="font-mono text-[11px] text-on-surface-variant">{p.sku}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-on-surface-variant">{p.subtitle}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">{p.completeness}%</td>
                        <td className="px-4 py-3">
                          <ProductStatusBadge status={p.status} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Link
                            href={`/products/${p.id}`}
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline whitespace-nowrap"
                          >
                            Bổ sung ngay <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-surface border border-outline-variant rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-[18px]">Mở công cụ Nhập / Xuất đầy đủ</h2>
            <p className="text-[13px] text-on-surface-variant mt-1">
              Tải lên tệp CSV/JSON để cập nhật hàng loạt SKU lỗi hoặc xuất báo cáo giá vốn và manifest 3D.
            </p>
          </div>
          <Link
            href="/import-export"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold shrink-0"
          >
            Đi tới Nhập / Xuất
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}
    </div>
  );
}
