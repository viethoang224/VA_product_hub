'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import {
  Package,
  Inbox,
  Images,
  FolderKanban,
  ArrowRight,
  Trash2,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  TrendingUp,
  Layers,
  History,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { formatCurrency, formatNumber } from '@/lib/format';
import { FallbackImage } from '@/components/FallbackImage';
import { MediaApprovalStatusText, StockStatusBadge } from '@/components/StatusBadge';

export default function DashboardPage() {
  const products = useHubSelector((s) => s.products);
  const captures = useHubSelector((s) => s.captures);
  const media = useHubSelector((s) => s.media);
  const projects = useHubSelector((s) => s.projects);
  const activities = useHubSelector((s) => s.activities);
  const currency = useHubSelector((s) => s.settings.currency);
  const {
    dismissCapture,
    convertCaptureToProduct,
    setAddProductModalOpen,
    setUploadModalOpen,
  } = useHubActions();

  const totalCatalogCount = 1284 + Math.max(0, products.length - 6);
  const captureCount = 18 - Math.max(0, 3 - captures.length);
  const mediaCount = 4620 + Math.max(0, media.length - 8);
  const projectCount = projects.length > 3 ? projects.length : 12;

  const { readyCount, missingActualCount, missingInfoCount } = useMemo(() => {
    let ready = 0;
    let missingActual = 0;
    let missingInfo = 0;
    for (let i = 0; i < products.length; i += 1) {
      const st = products[i].status;
      if (st === 'ready') ready += 1;
      else if (st === 'missing_actual') missingActual += 1;
      else missingInfo += 1;
    }
    return {
      readyCount: ready,
      missingActualCount: missingActual,
      missingInfoCount: missingInfo,
    };
  }, [products]);

  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const baseTotal = Math.max(1, products.length);

  // Scaled lifecycle numbers matching Stitch proportions
  const pipelineRows = [
    {
      label: 'Sẵn sàng kinh doanh (Business Ready)',
      sub: 'Đủ thông số, giá thành, ảnh thực tế & 3D',
      count: Math.round((readyCount / baseTotal) * totalCatalogCount),
      percent: Math.round((readyCount / baseTotal) * 100),
      barClass: 'bg-emerald-700',
      icon: CheckCircle2,
      iconClass: 'text-emerald-700',
    },
    {
      label: 'Thiếu hình ảnh thực tế (Missing Actual)',
      sub: 'Cần chụp bổ sung từ xưởng / showroom',
      count: Math.round((missingActualCount / baseTotal) * totalCatalogCount),
      percent: Math.round((missingActualCount / baseTotal) * 100),
      barClass: 'bg-amber-600',
      icon: AlertTriangle,
      iconClass: 'text-amber-700',
    },
    {
      label: 'Thiếu thông tin sản phẩm (Missing Info)',
      sub: 'Chưa hoàn tất giá vốn, kích thước hoặc mô hình 3D',
      count: Math.round((missingInfoCount / baseTotal) * totalCatalogCount),
      percent: Math.round((missingInfoCount / baseTotal) * 100),
      barClass: 'bg-error',
      icon: AlertCircle,
      iconClass: 'text-error',
    },
  ];

  const kpis = [
    {
      title: 'Tổng sản phẩm',
      value: formatNumber(totalCatalogCount),
      delta: '+24 SKU tháng này',
      icon: Package,
      href: '/products',
      tone: 'bg-primary-container text-primary',
    },
    {
      title: 'Capture Inbox',
      value: formatNumber(Math.max(0, captureCount)),
      delta: `${captures.length} mẫu chờ duyệt nhanh`,
      icon: Inbox,
      href: '#capture-inbox',
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      title: 'Tài nguyên Media',
      value: formatNumber(mediaCount),
      delta: 'Ảnh 2D, thực tế & 3D GLB',
      icon: Images,
      href: '/media',
      tone: 'bg-secondary-container text-secondary',
    },
    {
      title: 'Dự án BOQ',
      value: formatNumber(projectCount),
      delta: `${projects.length} dự án đang hoạt động`,
      icon: FolderKanban,
      href: '/projects',
      tone: 'bg-emerald-50 text-emerald-700',
    },
  ];

  return (
    <div className="space-y-6 page-enter">
      {/* Page Title Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display font-bold text-[20px] sm:text-[24px] leading-tight tracking-tight text-on-surface">
            Tổng quan Workspace
          </h1>
          <p className="text-[12px] sm:text-[13px] text-on-surface-variant mt-0.5">
            Theo dõi nhanh vòng đời dữ liệu sản phẩm, hộp thư Capture Inbox và tiến độ các dự án decor.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="h-9 px-3 sm:px-3.5 rounded-md border border-outline bg-surface text-[12px] sm:text-[13px] font-medium text-on-surface hover:bg-surface-container transition-colors whitespace-nowrap"
          >
            Tải lên Media
          </button>
          <button
            type="button"
            onClick={() => setAddProductModalOpen(true)}
            className="h-9 px-3.5 sm:px-4 rounded-md bg-primary text-on-primary text-[12px] sm:text-[13px] font-semibold hover:bg-secondary transition-colors whitespace-nowrap"
          >
            + Thêm sản phẩm
          </button>
        </div>
      </div>

      {/* KPI Row (2-col on phones/Z Flip & tablet, 4-col on desktop) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.title}
              href={kpi.href}
              className="group bg-surface border border-outline-variant rounded-md p-3 sm:p-4 hover:border-primary/50 transition-colors flex items-start justify-between gap-2 sm:gap-3"
            >
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide truncate">
                  {kpi.title}
                </div>
                <div className="font-display font-bold text-[22px] sm:text-[28px] leading-tight text-on-surface mt-1 tabular-nums">
                  {kpi.value}
                </div>
                <div className="text-[11px] sm:text-[12px] text-on-surface-variant mt-1 flex items-center gap-1">
                  <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-700 shrink-0" />
                  <span className="truncate">{kpi.delta}</span>
                </div>
              </div>
              <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-md flex items-center justify-center shrink-0 ${kpi.tone}`}>
                <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Middle Section: Quick Capture Inbox + Product Lifecycle Pipeline */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Quick Capture Inbox */}
        <section
          id="capture-inbox"
          className="xl:col-span-7 bg-surface border border-outline-variant rounded-md flex flex-col"
        >
          <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Inbox className="w-4 h-4 text-primary" />
              <h2 className="font-display font-bold text-[16px] text-on-surface">
                Quick Capture Inbox
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary text-[11px] font-mono font-semibold tabular-nums">
                {captures.length} mới
              </span>
            </div>
            <Link
              href="/media"
              className="text-[12px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              Mở thư viện Media
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="p-5 flex-1">
            {captures.length === 0 ? (
              <div className="text-center py-10 text-[13px] text-on-surface-variant border border-dashed border-outline rounded-md">
                Hộp thư Capture Inbox đã sạch sẽ. Nhấn &ldquo;Tải lên Media&rdquo; để thêm mẫu tham chiếu mới.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
                {captures.map((cap) => (
                  <div
                    key={cap.id}
                    className="border border-outline-variant rounded-md overflow-hidden bg-surface-container-low flex flex-col"
                  >
                    <div className="relative h-36 bg-surface-container">
                      <FallbackImage
                        src={cap.image}
                        alt={cap.title}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-sidebar/85 text-white text-[10px] font-semibold">
                        {cap.source}
                      </span>
                    </div>
                    <div className="p-3 flex-1 flex flex-col">
                      <h3 className="text-[13px] font-semibold text-on-surface line-clamp-2 leading-snug">
                        {cap.title}
                      </h3>
                      <p className="text-[11px] text-on-surface-variant mt-1 line-clamp-2 flex-1">
                        {cap.note}
                      </p>
                      <div className="text-[10px] font-mono text-on-surface-variant mt-2 pt-2 border-t border-outline-variant flex items-center justify-between">
                        <span>{cap.capturedBy}</span>
                        <span>{cap.capturedAt}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-2.5">
                        <button
                          type="button"
                          onClick={() => convertCaptureToProduct(cap.id)}
                          className="flex-1 h-8 px-2 rounded bg-primary text-on-primary text-[11px] font-semibold hover:bg-secondary transition-colors whitespace-nowrap"
                        >
                          Chuyển thành SP
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissCapture(cap.id)}
                          title="Loại bỏ khỏi Inbox"
                          aria-label="Loại bỏ khỏi Inbox"
                          className="w-8 h-8 rounded border border-outline bg-surface text-on-surface-variant hover:text-error hover:border-error flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Product Lifecycle Pipeline */}
        <section className="xl:col-span-5 bg-surface border border-outline-variant rounded-md flex flex-col">
          <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              <h2 className="font-display font-bold text-[16px] text-on-surface">
                Product Lifecycle Pipeline
              </h2>
            </div>
            <Link
              href="/data-quality"
              className="text-[12px] font-semibold text-primary hover:underline"
            >
              Kiểm tra dữ liệu
            </Link>
          </div>
          <div className="p-5 space-y-5 flex-1 flex flex-col justify-between">
            <div className="space-y-4">
              {pipelineRows.map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.label} className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${row.iconClass}`} />
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-on-surface truncate">
                            {row.label}
                          </div>
                          <div className="text-[11px] text-on-surface-variant">{row.sub}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <div className="text-[13px] font-semibold text-on-surface">
                          {formatNumber(row.count)} SKU
                        </div>
                        <div className="text-[11px] text-on-surface-variant">{row.percent}%</div>
                      </div>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-surface-container overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${row.barClass}`}
                        style={{ width: `${Math.max(4, row.percent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-outline-variant flex items-center justify-between text-[12px]">
              <span className="text-on-surface-variant">
                Tổng sản phẩm mẫu đang quản lý trực tiếp
              </span>
              <Link
                href="/products"
                className="font-mono font-semibold text-primary hover:underline tabular-nums"
              >
                {products.length} SKU chi tiết →
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Grid: Active Decor Projects & BOQ + Recent Activities */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-8 bg-surface border border-outline-variant rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
            <h2 className="font-display font-bold text-[16px] text-on-surface">
              Active Decor Projects &amp; BOQ
            </h2>
            <Link
              href="/projects"
              className="text-[12px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              Xem tất cả BOQ
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  <th className="px-5 py-3">Dự án / Khách hàng</th>
                  <th className="px-4 py-3 text-right">Hạng mục</th>
                  <th className="px-4 py-3 text-right">Dự toán tạm tính</th>
                  <th className="px-4 py-3">Hạn giao</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[13px]">
                {projects.map((proj) => {
                  const computedSum = proj.items.reduce(
                    (s, it) => s + it.needed * it.unitPrice,
                    0
                  );
                  const budget = proj.totalBudgetLabel || computedSum;
                  const tone =
                    proj.status === 'ready'
                      ? 'emerald'
                      : proj.status === 'in_progress'
                      ? 'amber'
                      : 'error';
                  return (
                    <tr key={proj.id} className="hover:bg-surface-container-low/70 transition-colors">
                      <td className="px-5 py-3">
                        <div className="font-semibold text-on-surface">{proj.name}</div>
                        <div className="text-[12px] text-on-surface-variant">{proj.client}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {proj.items.length} / {proj.totalItemsTarget}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        {formatCurrency(budget, currency)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {proj.dueDate}
                      </td>
                      <td className="px-4 py-3">
                        <StockStatusBadge tone={tone} label={proj.statusLabel} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href="/projects"
                          className="text-[12px] font-semibold text-primary hover:underline whitespace-nowrap"
                        >
                          Mở BOQ
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Activities */}
        <section
          id="recent-activities"
          className="xl:col-span-4 bg-surface border border-outline-variant rounded-md flex flex-col"
        >
          <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              <h2 className="font-display font-bold text-[16px] text-on-surface">
                Hoạt động gần đây
              </h2>
            </div>
            <Link
              href="/activities"
              className="text-[12px] font-semibold text-primary hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              Xem tất cả
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="p-3 divide-y divide-outline-variant overflow-y-auto max-h-[380px]">
            {activities.slice(0, 8).map((act) => {
              const linkedMedia = act.mediaId ? mediaById.get(act.mediaId) : undefined;
              const liveStatus = linkedMedia?.approvalStatus || act.reviewStatus;
              const isPendingReview = liveStatus === 'pending';
              const targetHref = isPendingReview ? '/media/review' : act.href || '/activities';

              return (
                <Link
                  key={act.id}
                  href={targetHref}
                  className="group flex items-start justify-between gap-2.5 py-2.5 px-2 -mx-1 rounded-md hover:bg-surface-container-low transition-colors first:pt-2 last:pb-2"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {act.thumbnail && (
                      <div className="w-9 h-9 rounded overflow-hidden border border-outline-variant bg-surface-container shrink-0 mt-0.5">
                        <FallbackImage
                          src={act.thumbnail}
                          alt={act.target}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] leading-snug truncate">
                        <span className="font-semibold text-on-surface">{act.action}</span>
                        <span className="text-on-surface-variant mx-1.5" aria-hidden="true">—</span>
                        <span className="font-medium text-primary group-hover:underline">
                          {act.target}
                        </span>
                      </div>
                      {act.detail && (
                        <p className="text-[11px] text-on-surface-variant truncate mt-0.5">
                          {act.detail}
                        </p>
                      )}
                      <div className="text-[11px] text-on-surface-variant mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="font-medium text-on-surface">{act.actor}</span>
                        {act.role && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{act.role}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{act.timestamp}</span>
                        {liveStatus && (
                          <>
                            <span aria-hidden="true">·</span>
                            <MediaApprovalStatusText status={liveStatus} compact />
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 mt-1">
                    {isPendingReview && (
                      <span className="text-[11px] font-semibold text-primary group-hover:underline whitespace-nowrap">
                        Duyệt
                      </span>
                    )}
                    <ArrowUpRight className="w-3.5 h-3.5 text-on-surface-variant group-hover:text-primary shrink-0 transition-colors" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
