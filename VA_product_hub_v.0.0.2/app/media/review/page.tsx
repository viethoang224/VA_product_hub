'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  ArrowUpRight,
  Film,
  Images,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  XCircle,
  CheckSquare,
  Trash2,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { FallbackImage } from '@/components/FallbackImage';
import type { CaptureModalMode } from '@/components/MediaCaptureModal';
import type { MediaApprovalStatus, MediaAsset, MediaSource } from '@/lib/types';

const MediaCaptureModal = dynamic(
  () => import('@/components/MediaCaptureModal').then((mod) => mod.MediaCaptureModal),
  { ssr: false }
);

type QueueFilter = 'pending' | 'synced' | 'rejected' | 'all';

const QUICK_REVIEW_NOTES = [
  'Đúng màu sắc & chất liệu hoàn thiện thực tế',
  'Ánh sáng đạt chuẩn, rõ chi tiết sản phẩm',
  'Ảnh mờ / thiếu sáng, cần chụp lại',
  'Sai góc chụp hoặc thiếu góc cận chi tiết',
];

function resolveMeta(asset: MediaAsset) {
  const isVideo =
    asset.mediaType === 'video' ||
    Boolean(asset.videoUrl) ||
    /\.(mp4|webm|mov)$/i.test(asset.filename);
  const source: MediaSource =
    asset.source ||
    (asset.folder === 'capture/camera/'
      ? 'camera'
      : asset.folder === 'capture/screenshot/'
      ? 'screenshot'
      : 'upload');
  const approvalStatus: MediaApprovalStatus =
    asset.approvalStatus || (asset.syncedToProduct || asset.linkedSku ? 'approved' : 'pending');
  const syncedToProduct = Boolean(asset.syncedToProduct);
  return { isVideo, source, approvalStatus, syncedToProduct };
}

function sourceLabel(source: MediaSource) {
  if (source === 'camera') return 'Camera phần mềm';
  if (source === 'screenshot') return 'Chụp màn hình nhanh';
  return 'Tải lên / URL';
}

function statusTextInfo(status: MediaApprovalStatus, synced: boolean) {
  if (status === 'approved' && synced) {
    return { label: 'Đã duyệt & đồng bộ', colorClass: 'text-emerald-700', icon: CheckCircle2 };
  }
  if (status === 'approved') {
    return { label: 'Đã duyệt mẫu', colorClass: 'text-primary', icon: CheckCircle2 };
  }
  if (status === 'rejected') {
    return { label: 'Yêu cầu chụp lại', colorClass: 'text-red-700', icon: XCircle };
  }
  return { label: 'Chờ duyệt mẫu', colorClass: 'text-amber-700', icon: Clock };
}

export default function MediaReviewPage() {
  const media = useHubSelector((s) => s.media);
  const products = useHubSelector((s) => s.products);
  const {
    addMediaAsset,
    reviewMediaAsset,
    approveAndSyncMediaToProduct,
    batchApproveAndSyncMedia,
    deleteMediaAsset,
    pushToast,
  } = useHubActions();

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const productBySku = useMemo(() => new Map(products.map((p) => [p.sku, p])), [products]);
  const productOptions = useMemo(
    () => products.map((p) => ({ id: p.id, sku: p.sku, name: p.name })),
    [products]
  );

  const [queueFilter, setQueueFilter] = useState<QueueFilter>('pending');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredQuery = useDeferredValue(searchQuery);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [stageMode, setStageMode] = useState<'single' | 'compare'>('compare');
  const [setAsPrimary, setSetAsPrimary] = useState<boolean>(true);
  const [productSelectionByAsset, setProductSelectionByAsset] = useState<Record<string, string>>({});
  const [noteByAsset, setNoteByAsset] = useState<Record<string, string>>({});

  // Capture new sample modal
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureMode, setCaptureMode] = useState<CaptureModalMode>('camera_photo');

  const stats = useMemo(() => {
    let pending = 0;
    let synced = 0;
    let rejected = 0;
    for (const item of media) {
      const m = resolveMeta(item);
      if (m.approvalStatus === 'pending') pending += 1;
      else if (m.approvalStatus === 'rejected') rejected += 1;
      if (m.approvalStatus === 'approved' && m.syncedToProduct) synced += 1;
    }
    const syncRate = media.length > 0 ? Math.round((synced / media.length) * 100) : 0;
    return { total: media.length, pending, synced, rejected, syncRate };
  }, [media]);

  const queueItems = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return media.filter((asset) => {
      const meta = resolveMeta(asset);
      if (queueFilter === 'pending' && meta.approvalStatus !== 'pending') return false;
      if (queueFilter === 'synced' && !(meta.approvalStatus === 'approved' && meta.syncedToProduct)) {
        return false;
      }
      if (queueFilter === 'rejected' && meta.approvalStatus !== 'rejected') return false;
      if (typeFilter === 'image' && meta.isVideo) return false;
      if (typeFilter === 'video' && !meta.isVideo) return false;
      if (
        q &&
        !asset.filename.toLowerCase().includes(q) &&
        !(asset.linkedSku || '').toLowerCase().includes(q) &&
        !(asset.linkedProductName || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [media, queueFilter, typeFilter, deferredQuery]);

  const activeAsset = useMemo(() => {
    if (selectedId) {
      const found = queueItems.find((m) => m.id === selectedId);
      if (found) return found;
    }
    return queueItems[0] || null;
  }, [queueItems, selectedId]);

  const activeIndex = activeAsset ? queueItems.findIndex((m) => m.id === activeAsset.id) : -1;
  const activeMeta = activeAsset ? resolveMeta(activeAsset) : null;

  const resolvedTargetProductId = useMemo(() => {
    if (!activeAsset) return '';
    if (productSelectionByAsset[activeAsset.id]) {
      return productSelectionByAsset[activeAsset.id];
    }
    const matched =
      (activeAsset.syncedProductId ? productById.get(activeAsset.syncedProductId) : undefined) ||
      (activeAsset.linkedSku ? productBySku.get(activeAsset.linkedSku) : undefined);
    return matched?.id || products[0]?.id || '';
  }, [activeAsset, productSelectionByAsset, productById, productBySku, products]);

  const targetProduct = useMemo(
    () => (resolvedTargetProductId ? productById.get(resolvedTargetProductId) || null : null),
    [productById, resolvedTargetProductId]
  );

  const activeNote = activeAsset
    ? noteByAsset[activeAsset.id] !== undefined
      ? noteByAsset[activeAsset.id]
      : activeAsset.reviewNote || ''
    : '';

  const syncedHistory = useMemo(
    () =>
      media.filter((asset) => {
        const meta = resolveMeta(asset);
        return meta.approvalStatus === 'approved' && meta.syncedToProduct;
      }),
    [media]
  );

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const advanceAfterAction = (currentId: string) => {
    const remaining = queueItems.filter((m) => m.id !== currentId);
    if (remaining.length > 0) {
      const nextIdx = Math.min(Math.max(activeIndex, 0), remaining.length - 1);
      setSelectedId(remaining[nextIdx].id);
    } else {
      setSelectedId(null);
    }
  };

  const handleApproveAndSync = () => {
    if (!activeAsset || !resolvedTargetProductId) return;
    approveAndSyncMediaToProduct(activeAsset.id, resolvedTargetProductId, {
      setAsPrimary,
      note: activeNote.trim() || undefined,
    });
    if (queueFilter === 'pending') {
      advanceAfterAction(activeAsset.id);
    }
  };

  const handleReject = () => {
    if (!activeAsset) return;
    reviewMediaAsset(
      activeAsset.id,
      'rejected',
      activeNote.trim() || 'Cần chụp hoặc quay lại để đảm bảo rõ chi tiết mẫu'
    );
    if (queueFilter === 'pending') {
      advanceAfterAction(activeAsset.id);
    }
  };

  const handleDeleteActive = () => {
    if (!activeAsset) return;
    const idToDelete = activeAsset.id;
    advanceAfterAction(idToDelete);
    deleteMediaAsset(idToDelete);
    setCheckedIds((prev) => prev.filter((x) => x !== idToDelete));
    setConfirmDeleteId(null);
  };

  const checkedIdSet = useMemo(() => new Set(checkedIds), [checkedIds]);

  const handleBatchApproveSync = () => {
    const visibleChecked = queueItems.filter((m) => checkedIdSet.has(m.id));
    if (visibleChecked.length === 0) return;

    const batchEntries: Array<{ mediaId: string; productId: string; note?: string }> = [];
    visibleChecked.forEach((asset) => {
      const selectedProdId = productSelectionByAsset[asset.id];
      const prod =
        (selectedProdId ? productById.get(selectedProdId) : undefined) ||
        (asset.syncedProductId ? productById.get(asset.syncedProductId) : undefined) ||
        (asset.linkedSku ? productBySku.get(asset.linkedSku) : undefined);
      if (prod) {
        batchEntries.push({
          mediaId: asset.id,
          productId: prod.id,
          note: noteByAsset[asset.id] || 'Duyệt & đồng bộ hàng loạt',
        });
      }
    });

    const syncedCount = batchApproveAndSyncMedia(batchEntries);

    if (syncedCount === 0) {
      pushToast('Các mẫu đã chọn chưa gắn sản phẩm đích — hãy chọn từng mẫu để chỉ định SKU', 'warning');
    } else if (syncedCount < visibleChecked.length) {
      pushToast(
        `Đã đồng bộ ${syncedCount}/${visibleChecked.length} mẫu (một số mẫu chưa có sản phẩm đích)`,
        'info'
      );
    }
    setCheckedIds([]);
  };

  const visibleCheckedCount = useMemo(
    () => queueItems.reduce((acc, m) => acc + (checkedIdSet.has(m.id) ? 1 : 0), 0),
    [queueItems, checkedIdSet]
  );

  return (
    <div className="space-y-5 page-enter">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-[12px] text-on-surface-variant mb-1">
            <Link href="/media" className="hover:text-primary transition-colors">
              Media Management
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-on-surface font-medium">Duyệt &amp; Đồng bộ mẫu</span>
          </div>
          <h1 className="font-display font-bold text-[20px] sm:text-[24px] text-on-surface tracking-tight">
            Duyệt &amp; Đồng bộ mẫu
          </h1>
          <p className="text-[12px] sm:text-[13px] text-on-surface-variant mt-0.5">
            Kiểm định ảnh và video mẫu chụp từ Camera / màn hình, đối chiếu với hồ sơ sản phẩm và đồng bộ sao lưu vào Product Management.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/media"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-on-surface text-[13px] font-medium hover:bg-surface-container-low transition-colors whitespace-nowrap"
          >
            <Images className="w-4 h-4" />
            Kho lưu trữ
          </Link>
          <button
            type="button"
            onClick={() => {
              setCaptureMode('camera_photo');
              setCaptureOpen(true);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            Chụp / Quay mẫu mới
          </button>
        </div>
      </div>

      {/* Single-Elevation Horizontal Metrics Bar */}
      <div className="bg-surface border border-outline-variant rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-outline-variant">
        <button
          type="button"
          onClick={() => setQueueFilter('pending')}
          className={`p-4 text-left transition-colors hover:bg-surface-container-low/60 ${
            queueFilter === 'pending' ? 'bg-amber-50/40' : ''
          }`}
        >
          <div className="text-[12px] text-on-surface-variant font-medium">Chờ kiểm duyệt</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display font-bold text-[24px] leading-none text-amber-700 tabular-nums">
              {stats.pending}
            </span>
            <span className="text-[12px] text-on-surface-variant">mẫu đang đợi</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setQueueFilter('synced')}
          className={`p-4 text-left transition-colors hover:bg-surface-container-low/60 ${
            queueFilter === 'synced' ? 'bg-emerald-50/40' : ''
          }`}
        >
          <div className="text-[12px] text-on-surface-variant font-medium">Đã duyệt &amp; đồng bộ</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display font-bold text-[24px] leading-none text-emerald-700 tabular-nums">
              {stats.synced}
            </span>
            <span className="text-[12px] text-on-surface-variant">đã sao lưu SP</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setQueueFilter('rejected')}
          className={`p-4 text-left transition-colors hover:bg-surface-container-low/60 ${
            queueFilter === 'rejected' ? 'bg-red-50/40' : ''
          }`}
        >
          <div className="text-[12px] text-on-surface-variant font-medium">Yêu cầu chụp lại</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display font-bold text-[24px] leading-none text-red-700 tabular-nums">
              {stats.rejected}
            </span>
            <span className="text-[12px] text-on-surface-variant">mẫu từ chối</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setQueueFilter('all')}
          className={`p-4 text-left transition-colors hover:bg-surface-container-low/60 ${
            queueFilter === 'all' ? 'bg-primary-container/25' : ''
          }`}
        >
          <div className="text-[12px] text-on-surface-variant font-medium">Tỷ lệ đồng bộ kho</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display font-bold text-[24px] leading-none text-on-surface tabular-nums">
              {stats.syncRate}%
            </span>
            <span className="text-[12px] font-mono text-on-surface-variant tabular-nums">
              {stats.synced}/{stats.total} tệp
            </span>
          </div>
        </button>
      </div>

      {/* Main Split-Pane Approval Workstation */}
      <div className="bg-surface border border-outline-variant rounded-md overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-outline-variant">
        {/* Left Pane: Approval Queue (compact on mobile/Z Flip/tablet portrait so stage stays reachable) */}
        <div className="lg:col-span-4 flex flex-col max-h-[320px] lg:min-h-[540px] lg:max-h-[760px]">
          <div className="p-3 sm:p-4 border-b border-outline-variant space-y-2.5 sm:space-y-3 bg-surface-container-low/40">
            {/* Queue Status Segmented Control */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-surface-container border border-outline-variant">
              {[
                { id: 'pending' as const, label: 'Chờ duyệt' },
                { id: 'synced' as const, label: 'Đồng bộ' },
                { id: 'rejected' as const, label: 'Từ chối' },
                { id: 'all' as const, label: 'Tất cả' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setQueueFilter(t.id);
                    setCheckedIds([]);
                  }}
                  className={`h-7 px-1 sm:px-1.5 rounded text-[10px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    queueFilter === t.id
                      ? 'bg-surface text-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Search & Media Type Toggle */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm tên tệp hoặc mã SKU..."
                  className="w-full h-8 pl-8 pr-2.5 rounded-md border border-outline-variant bg-surface text-[12px] focus:outline-none focus:border-primary"
                />
              </div>
              <div className="inline-flex rounded-md border border-outline-variant bg-surface p-0.5 shrink-0">
                {[
                  { id: 'all' as const, label: 'All' },
                  { id: 'image' as const, label: 'Ảnh' },
                  { id: 'video' as const, label: 'Video' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTypeFilter(opt.id)}
                    className={`h-7 px-2 rounded text-[11px] font-semibold transition-colors ${
                      typeFilter === opt.id
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Batch Action Strip */}
            {visibleCheckedCount > 0 && (
              <div className="pt-2 border-t border-outline-variant flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-on-surface tabular-nums">
                  Đã chọn {visibleCheckedCount} mẫu
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCheckedIds([])}
                    className="h-7 px-2 rounded text-[11px] text-on-surface-variant hover:text-on-surface"
                  >
                    Bỏ chọn
                  </button>
                  <button
                    type="button"
                    onClick={handleBatchApproveSync}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 whitespace-nowrap"
                  >
                    <Check className="w-3 h-3" />
                    Duyệt &amp; đồng bộ ({visibleCheckedCount})
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Queue Rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-outline-variant">
            {queueItems.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-600/80" />
                <div className="text-[13px] font-semibold text-on-surface">
                  {queueFilter === 'pending'
                    ? 'Không còn mẫu nào chờ duyệt'
                    : 'Không tìm thấy mẫu phù hợp'}
                </div>
                <p className="text-[12px] text-on-surface-variant">
                  {queueFilter === 'pending'
                    ? 'Tất cả ảnh và video trong hàng chờ đã được kiểm duyệt và xử lý.'
                    : 'Thử đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.'}
                </p>
              </div>
            ) : (
              queueItems.map((item) => {
                const meta = resolveMeta(item);
                const statusInfo = statusTextInfo(meta.approvalStatus, meta.syncedToProduct);
                const StatusIcon = statusInfo.icon;
                const isActive = activeAsset?.id === item.id;
                const isChecked = checkedIdSet.has(item.id);

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`p-3 flex items-start gap-2.5 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-primary-container/45'
                        : 'hover:bg-surface-container-low/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCheck(item.id);
                      }}
                      aria-label={`Chọn ${item.filename}`}
                      className="mt-1 text-on-surface-variant hover:text-primary shrink-0"
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-primary" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    {/* Thumbnail */}
                    <div className="relative w-14 h-11 rounded overflow-hidden bg-neutral-950 shrink-0 border border-outline-variant">
                      {item.image ? (
                        <FallbackImage
                          src={item.image}
                          alt={item.filename}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/60">
                          <Film className="w-4 h-4" />
                        </div>
                      )}
                      {meta.isVideo && (
                        <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </span>
                      )}
                    </div>

                    {/* Text Metadata (Unboxed, Zero-Pill) */}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-mono text-[12px] font-semibold text-on-surface truncate">
                        {item.filename}
                      </div>
                      <div className="text-[11px] text-on-surface-variant flex items-center gap-1.5 truncate">
                        <span>{meta.isVideo ? 'Video' : 'Ảnh'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sourceLabel(meta.source)}</span>
                        {item.uploadedBy && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{item.uploadedBy}</span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                        <span className="font-mono text-primary truncate">
                          {item.linkedSku || 'Chưa gắn SKU'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium shrink-0 ${statusInfo.colorClass}`}
                        >
                          <StatusIcon className="w-3 h-3" />
                          {statusInfo.label}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Inspection & Backup Sync Stage */}
        <div className="lg:col-span-8 flex flex-col">
          {!activeAsset || !activeMeta ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-md bg-surface-container flex items-center justify-center text-on-surface-variant">
                <CheckCircle2 className="w-6 h-6 text-emerald-700" />
              </div>
              <div className="font-display font-bold text-[16px] text-on-surface">
                Hàng chờ kiểm duyệt đang trống
              </div>
              <p className="text-[13px] text-on-surface-variant max-w-md">
                Chọn tab &ldquo;Đồng bộ&rdquo; hoặc &ldquo;Tất cả&rdquo; bên trái để rà soát lịch sử, hoặc chụp / quay mẫu mới từ camera để bắt đầu quy trình duyệt.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCaptureMode('camera_photo');
                  setCaptureOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
              >
                <Camera className="w-4 h-4" />
                Chụp / Quay mẫu mới
              </button>
            </div>
          ) : (
            <>
              {/* Stage Header */}
              <div className="px-5 py-3.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3 bg-surface-container-low/30">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-mono text-[14px] font-bold text-on-surface truncate">
                      {activeAsset.filename}
                    </h2>
                  </div>
                  <div className="text-[12px] text-on-surface-variant flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span>{activeAsset.formatLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sourceLabel(activeMeta.source)}</span>
                    {activeAsset.uploadedBy && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Gửi bởi <strong className="text-on-surface">{activeAsset.uploadedBy}</strong>
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{activeAsset.folder}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{activeAsset.uploadedAt}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Single vs Compare Toggle */}
                  <div className="inline-flex rounded-md border border-outline-variant bg-surface p-0.5">
                    <button
                      type="button"
                      onClick={() => setStageMode('single')}
                      className={`h-7 px-2.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        stageMode === 'single'
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Xem mẫu
                    </button>
                    <button
                      type="button"
                      onClick={() => setStageMode('compare')}
                      className={`inline-flex items-center gap-1 h-7 px-2.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        stageMode === 'compare'
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <Columns2 className="w-3.5 h-3.5" />
                      So sánh SP
                    </button>
                  </div>

                  {/* Prev / Next Queue Nav */}
                  <div className="inline-flex items-center border border-outline-variant rounded-md bg-surface divide-x divide-outline-variant">
                    <button
                      type="button"
                      disabled={activeIndex <= 0}
                      onClick={() => {
                        if (activeIndex > 0) setSelectedId(queueItems[activeIndex - 1].id);
                      }}
                      aria-label="Mẫu trước"
                      className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-on-surface disabled:opacity-40"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="px-2.5 text-[11px] font-mono tabular-nums text-on-surface-variant">
                      {activeIndex + 1}/{queueItems.length}
                    </span>
                    <button
                      type="button"
                      disabled={activeIndex < 0 || activeIndex >= queueItems.length - 1}
                      onClick={() => {
                        if (activeIndex < queueItems.length - 1) {
                          setSelectedId(queueItems[activeIndex + 1].id);
                        }
                      }}
                      aria-label="Mẫu tiếp theo"
                      className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-on-surface disabled:opacity-40"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Visual Inspection Stage */}
              <div className="p-5 border-b border-outline-variant bg-surface-container-low/30">
                <div
                  className={`grid gap-4 items-stretch ${
                    stageMode === 'compare' && targetProduct
                      ? 'grid-cols-1 md:grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {/* Captured / Uploaded Sample Preview */}
                  <div className="flex flex-col space-y-2">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-on-surface">
                        {activeMeta.isVideo ? 'Video mẫu cần duyệt' : 'Ảnh mẫu cần duyệt'}
                      </span>
                      <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                        {activeMeta.isVideo && activeAsset.durationLabel
                          ? `${activeAsset.durationLabel} · ${activeAsset.sizeLabel}`
                          : activeAsset.sizeLabel}
                      </span>
                    </div>
                    <div className="relative h-56 sm:h-72 rounded-md overflow-hidden bg-neutral-950 border border-outline-variant flex items-center justify-center">
                      {activeMeta.isVideo && activeAsset.videoUrl ? (
                        <video
                          src={activeAsset.videoUrl}
                          poster={activeAsset.image || undefined}
                          controls
                          className="w-full h-full object-contain"
                        />
                      ) : activeMeta.isVideo ? (
                        <div className="relative w-full h-full">
                          <FallbackImage
                            src={activeAsset.image}
                            alt={activeAsset.filename}
                            className="w-full h-full object-cover opacity-85"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent flex flex-col items-center justify-center text-white p-4 text-center gap-2">
                            <div className="w-12 h-12 rounded-full bg-black/60 border border-white/40 flex items-center justify-center">
                              <Play className="w-5 h-5 fill-current ml-0.5" />
                            </div>
                            <span className="text-[12px] font-medium">
                              Video mẫu ({activeAsset.durationLabel || activeAsset.formatLabel})
                            </span>
                          </div>
                        </div>
                      ) : (
                        <FallbackImage
                          src={activeAsset.image}
                          alt={activeAsset.filename}
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                  </div>

                  {/* Side-by-Side Target Product Comparison */}
                  {stageMode === 'compare' && targetProduct && (
                    <div className="flex flex-col space-y-2">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-semibold text-on-surface truncate">
                          Ảnh hồ sơ SP: {targetProduct.sku}
                        </span>
                        <span className="text-[11px] text-on-surface-variant shrink-0">
                          {(targetProduct.actualImages?.length || (targetProduct.actualImage ? 1 : 0)) > 0
                            ? `Đã có ${
                                targetProduct.actualImages?.length || 1
                              } ảnh thực tế`
                            : 'Chưa có ảnh thực tế'}
                        </span>
                      </div>
                      <div className="relative h-56 sm:h-72 rounded-md overflow-hidden bg-surface-container border border-outline-variant">
                        <FallbackImage
                          src={targetProduct.actualImage || targetProduct.image}
                          alt={targetProduct.name}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3.5 py-2.5 text-white">
                          <div className="text-[12px] font-semibold truncate">
                            {targetProduct.name}
                          </div>
                          <div className="text-[11px] text-white/80 truncate">
                            {targetProduct.material} · {targetProduct.dimensions}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Approval Decision & Product Backup Sync Form */}
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <label className="md:col-span-8 block">
                    <span className="text-[12px] font-semibold text-on-surface">
                      Sản phẩm đích trong Product Management
                    </span>
                    <select
                      value={resolvedTargetProductId}
                      onChange={(e) =>
                        setProductSelectionByAsset((prev) => ({
                          ...prev,
                          [activeAsset.id]: e.target.value,
                        }))
                      }
                      className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                    >
                      {products.map((p) => {
                        const actualCount = p.actualImages?.length || (p.actualImage ? 1 : 0);
                        return (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name} ({actualCount > 0 ? `${actualCount} ảnh thực tế` : 'Thiếu ảnh thực tế'})
                          </option>
                        );
                      })}
                    </select>
                  </label>

                  <div className="md:col-span-4 flex items-center justify-end">
                    {targetProduct && (
                      <Link
                        href={`/products/${targetProduct.id}`}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-outline bg-surface text-[12px] font-semibold text-primary hover:bg-surface-container-low whitespace-nowrap"
                      >
                        Mở hồ sơ {targetProduct.sku}
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>

                {/* Sync Destination Summary Line */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5 px-3.5 rounded-md bg-surface-container-low border border-outline-variant text-[12px]">
                  <div className="flex items-center gap-2 text-on-surface min-w-0">
                    <RefreshCw className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate">
                      Đích sao lưu:{' '}
                      <strong className="font-mono">
                        Product Management / {targetProduct?.sku || '---'} /{' '}
                        {activeMeta.isVideo ? 'Video mẫu đã duyệt' : 'Ảnh thực tế'}
                      </strong>
                    </span>
                  </div>
                  {!activeMeta.isVideo && (
                    <label className="inline-flex items-center gap-2 text-on-surface font-medium cursor-pointer shrink-0 select-none">
                      <input
                        type="checkbox"
                        checked={setAsPrimary}
                        onChange={(e) => setSetAsPrimary(e.target.checked)}
                        className="rounded border-outline text-primary focus:ring-primary"
                      />
                      <span>Đặt làm ảnh thực tế chính</span>
                    </label>
                  )}
                </div>

                {/* Review Note + Quick Presets */}
                <div className="space-y-2">
                  <label className="block">
                    <span className="text-[12px] font-semibold text-on-surface">
                      Ghi chú kiểm duyệt / lý do từ chối
                    </span>
                    <input
                      value={activeNote}
                      onChange={(e) =>
                        setNoteByAsset((prev) => ({
                          ...prev,
                          [activeAsset.id]: e.target.value,
                        }))
                      }
                      placeholder="Nhập nhận xét về ánh sáng, màu sắc hoàn thiện, góc chụp hoặc lý do yêu cầu chụp lại..."
                      className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_REVIEW_NOTES.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setNoteByAsset((prev) => ({
                            ...prev,
                            [activeAsset.id]: preset,
                          }))
                        }
                        className="px-2.5 py-1 rounded-md border border-outline-variant bg-surface text-[11px] text-on-surface-variant hover:text-on-surface hover:border-outline transition-colors"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Decision Action Row */}
                <div className="pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleReject}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-red-300 bg-surface text-red-700 text-[13px] font-semibold hover:bg-red-50 transition-colors whitespace-nowrap"
                    >
                      <XCircle className="w-4 h-4" />
                      Từ chối / Chụp lại
                    </button>
                    {confirmDeleteId === activeAsset.id ? (
                      <div className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-md border border-red-300 bg-red-50/70">
                        <span className="text-[12px] font-semibold text-red-800 whitespace-nowrap">
                          Xóa vĩnh viễn?
                        </span>
                        <button
                          type="button"
                          onClick={handleDeleteActive}
                          className="h-6 px-2.5 rounded bg-error text-on-error text-[11px] font-semibold hover:opacity-90"
                        >
                          Xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-6 px-2 rounded border border-outline bg-surface text-[11px] font-medium text-on-surface hover:bg-surface-container"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeAsset.id)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-outline bg-surface text-on-surface-variant text-[12px] font-medium hover:text-error hover:border-red-300 hover:bg-red-50/60 transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {activeMeta.isVideo ? 'Xóa video' : 'Xóa ảnh'}
                      </button>
                    )}
                    {activeMeta.approvalStatus !== 'pending' && (
                      <button
                        type="button"
                        onClick={() => reviewMediaAsset(activeAsset.id, 'pending')}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-outline bg-surface text-on-surface-variant text-[12px] font-medium hover:text-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Đưa về chờ duyệt
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!resolvedTargetProductId}
                    onClick={handleApproveAndSync}
                    className="inline-flex items-center gap-1.5 h-9 px-5 rounded-md bg-emerald-700 text-white text-[13px] font-semibold hover:bg-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <Check className="w-4 h-4" />
                    {activeMeta.syncedToProduct
                      ? 'Cập nhật & Đồng bộ lại vào Sản phẩm'
                      : 'Duyệt & Đồng bộ vào Sản phẩm'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Synced Backup Ledger Table */}
      <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-[15px] text-on-surface">
              Nhật ký đồng bộ sao lưu sang Product Management
            </h2>
            <p className="text-[12px] text-on-surface-variant">
              Danh sách các ảnh và video mẫu đã qua kiểm duyệt và sao lưu trực tiếp vào hồ sơ sản phẩm.
            </p>
          </div>
          <span className="font-mono text-[12px] text-on-surface-variant tabular-nums">
            {syncedHistory.length} bản ghi
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low/60 text-[11px] font-semibold text-on-surface-variant">
                <th className="py-2.5 px-4">Tệp Media</th>
                <th className="py-2.5 px-4">Định dạng &amp; Nguồn</th>
                <th className="py-2.5 px-4">Sản phẩm đích (SKU)</th>
                <th className="py-2.5 px-4">Thời gian đồng bộ</th>
                <th className="py-2.5 px-4">Ghi chú kiểm duyệt</th>
                <th className="py-2.5 px-4 text-right">Hồ sơ SP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px]">
              {syncedHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-on-surface-variant text-[13px]">
                    Chưa có tệp Media nào được đồng bộ sang Product Management.
                  </td>
                </tr>
              ) : (
                syncedHistory.map((item) => {
                  const meta = resolveMeta(item);
                  const linkedProd =
                    (item.syncedProductId ? productById.get(item.syncedProductId) : undefined) ||
                    (item.linkedSku ? productBySku.get(item.linkedSku) : undefined);

                  return (
                    <tr
                      key={item.id}
                      onClick={() => {
                        setQueueFilter('all');
                        setSelectedId(item.id);
                      }}
                      className="hover:bg-surface-container-low/60 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-8 rounded overflow-hidden bg-surface-container border border-outline-variant shrink-0">
                            <FallbackImage
                              src={item.image}
                              alt={item.filename}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="font-mono text-[12px] font-semibold text-on-surface truncate max-w-[220px]">
                            {item.filename}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-[12px] text-on-surface-variant whitespace-nowrap">
                        {meta.isVideo ? 'Video' : 'Hình ảnh'} · {item.formatLabel} · {sourceLabel(meta.source)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono text-[12px] font-semibold text-primary">
                          {item.linkedSku || linkedProd?.sku || '---'}
                        </div>
                        <div className="text-[11px] text-on-surface-variant truncate max-w-[220px]">
                          {item.linkedProductName || linkedProd?.name || ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {item.syncedAt || item.reviewedAt || item.uploadedAt}
                      </td>
                      <td className="py-2.5 px-4 text-[12px] text-on-surface-variant max-w-[240px] truncate">
                        {item.reviewNote || 'Đã đạt chuẩn mẫu'}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {linkedProd ? (
                          <Link
                            href={`/products/${linkedProd.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
                          >
                            Mở SP
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        ) : (
                          <span className="text-[12px] text-on-surface-variant">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Capture Modal (lazy-loaded on demand) */}
      {captureOpen && (
        <MediaCaptureModal
          open={captureOpen}
          initialMode={captureMode}
          products={productOptions}
          onClose={() => setCaptureOpen(false)}
          onSaveToMedia={(newAsset) => {
            const created = addMediaAsset(newAsset);
            setQueueFilter('pending');
            setSelectedId(created.id);
          }}
        />
      )}
    </div>
  );
}
