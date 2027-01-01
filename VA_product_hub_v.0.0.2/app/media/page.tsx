'use client';

import { Suspense, useDeferredValue, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, m } from 'motion/react';
import {
  Folder,
  FolderPlus,
  Upload,
  Trash2,
  Tag,
  X,
  Search,
  Images,
  Check,
  Camera,
  Video,
  MonitorSmartphone,
  CheckCircle2,
  Clock,
  XCircle,
  Play,
  ArrowUpRight,
  RefreshCw,
  SlidersHorizontal,
  Film,
  Save,
  ShieldCheck,
  RotateCcw,
  LayoutGrid,
  List,
  CheckSquare,
  Square,
  Pencil,
  Plus,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { FallbackImage } from '@/components/FallbackImage';
import type { CaptureModalMode } from '@/components/MediaCaptureModal';
import type {
  MediaApprovalStatus,
  MediaAsset,
  MediaCategory,
  MediaFolder,
  MediaSource,
} from '@/lib/types';

const MediaCaptureModal = dynamic(
  () => import('@/components/MediaCaptureModal').then((mod) => mod.MediaCaptureModal),
  { ssr: false }
);

const CATEGORY_CATALOG: { id: MediaCategory; label: string; shortLabel: string }[] = [
  { id: 'actual', label: 'Ảnh / Video thực tế', shortLabel: 'Thực tế' },
  { id: 'reference', label: 'Ảnh tham chiếu', shortLabel: 'Tham chiếu' },
  { id: 'commercial', label: 'Thương mại', shortLabel: 'Thương mại' },
  { id: 'concept_3d', label: 'Concept & 3D', shortLabel: 'Concept & 3D' },
];

const CATEGORY_LABELS: Record<MediaCategory, string> = {
  actual: 'Ảnh / Video thực tế',
  reference: 'Ảnh tham chiếu',
  commercial: 'Thương mại',
  concept_3d: 'Concept & 3D',
};

type WorkflowView = 'all' | 'review' | 'synced';
type MediaTypeFilter = 'ALL' | 'image' | 'video';
type SourceFilter = 'ALL' | MediaSource;
type DisplayMode = 'grid' | 'table';

function parseSizeToMb(sizeLabel: string): number {
  const num = parseFloat(sizeLabel.replace(/[^\d.]/g, ''));
  if (Number.isNaN(num)) return 0;
  if (/kb/i.test(sizeLabel)) return num / 1024;
  return num;
}

function resolveMediaMeta(asset: MediaAsset) {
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
  if (source === 'camera') return 'Camera';
  if (source === 'screenshot') return 'Màn hình';
  return 'Tải lên';
}

function approvalInfo(status: MediaApprovalStatus, synced: boolean) {
  if (status === 'approved' && synced) {
    return {
      label: 'Đã duyệt & Đồng bộ',
      textClass: 'text-emerald-700',
      icon: CheckCircle2,
    };
  }
  if (status === 'approved') {
    return {
      label: 'Đã duyệt mẫu',
      textClass: 'text-primary',
      icon: CheckCircle2,
    };
  }
  if (status === 'rejected') {
    return {
      label: 'Từ chối / Chụp lại',
      textClass: 'text-red-700',
      icon: XCircle,
    };
  }
  return {
    label: 'Chờ duyệt mẫu',
    textClass: 'text-amber-700',
    icon: Clock,
  };
}

function MediaLibraryContent() {
  const searchParams = useSearchParams();
  const urlView = searchParams.get('view');
  const urlTab = searchParams.get('tab');

  return (
    <MediaLibraryInner
      key={`${urlView || ''}:${urlTab || ''}`}
      urlView={urlView}
      urlTab={urlTab}
    />
  );
}

function MediaLibraryInner({
  urlView,
  urlTab,
}: {
  urlView: string | null;
  urlTab: string | null;
}) {
  const media = useHubSelector((s) => s.media);
  const mediaFolders = useHubSelector((s) => s.mediaFolders);
  const products = useHubSelector((s) => s.products);
  const {
    setUploadModalOpen,
    addMediaAsset,
    updateMediaAsset,
    reviewMediaAsset,
    approveAndSyncMediaToProduct,
    deleteMediaAsset,
    bulkDeleteMedia,
    addMediaFolder,
    deleteMediaFolder,
    bulkUpdateMedia,
    renameMediaTag,
    deleteMediaTag,
  } = useHubActions();

  const productOptions = useMemo(
    () => products.map((p) => ({ id: p.id, sku: p.sku, name: p.name })),
    [products]
  );

  // Filter & view state
  const [workflowView, setWorkflowView] = useState<WorkflowView>(
    urlView === 'review' ? 'review' : urlView === 'synced' ? 'synced' : 'all'
  );
  const [displayMode, setDisplayMode] = useState<DisplayMode>(
    urlTab === 'folders' ? 'table' : 'grid'
  );
  const [mediaTypeFilter, setMediaTypeFilter] = useState<MediaTypeFilter>('ALL');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('ALL');
  const [catFilter, setCatFilter] = useState<'ALL' | MediaCategory>('ALL');
  const [folder, setFolder] = useState<'ALL' | MediaFolder>('ALL');
  const [activeTag, setActiveTag] = useState<string>('');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  // Bulk organization selection & inline delete state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [bulkFolder, setBulkFolder] = useState<MediaFolder>('products/');
  const [bulkCategory, setBulkCategory] = useState<MediaCategory>('actual');
  const [bulkTagInput, setBulkTagInput] = useState('');

  // Folder creation modal & mobile/tablet collapsible rail state
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderPath, setNewFolderPath] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [newFolderRule, setNewFolderRule] = useState('');

  // Tag management state
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [editingTagValue, setEditingTagValue] = useState('');

  // Capture modal state
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureMode, setCaptureMode] = useState<CaptureModalMode>('camera_photo');

  // Asset Inspector & Approval modal state
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null);
  const [targetProductId, setTargetProductId] = useState<string>('');
  const [setAsPrimary, setSetAsPrimary] = useState<boolean>(true);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [editCategory, setEditCategory] = useState<MediaCategory>('actual');
  const [editFolder, setEditFolder] = useState<MediaFolder>('capture/camera/');
  const [editTags, setEditTags] = useState<string>('');

  const activeAsset = useMemo(
    () => (activeAssetId ? media.find((m) => m.id === activeAssetId) || null : null),
    [activeAssetId, media]
  );

  // Combine system/custom folders with any legacy folder paths on assets
  const allFolders = useMemo(() => {
    const knownPaths = new Set(mediaFolders.map((f) => f.path));
    const extras = Array.from(new Set(media.map((m) => m.folder)))
      .filter((p) => !knownPaths.has(p))
      .map((p) => ({
        id: `ext-${p}`,
        path: p,
        name: p.replace(/\/$/, ''),
        description: 'Thư mục lưu trữ tùy chỉnh.',
        autoRule: 'Phân loại thủ công',
        isSystem: false,
      }));
    return [...mediaFolders, ...extras];
  }, [mediaFolders, media]);

  const folderStats = useMemo(() => {
    const map = new Map<string, { total: number; totalMb: number }>();
    media.forEach((m) => {
      const prev = map.get(m.folder) || { total: 0, totalMb: 0 };
      prev.total += 1;
      prev.totalMb += parseSizeToMb(m.sizeLabel);
      map.set(m.folder, prev);
    });
    return map;
  }, [media]);

  const activeFolderConfig = useMemo(
    () => (folder === 'ALL' ? null : allFolders.find((f) => f.path === folder) || null),
    [folder, allFolders]
  );

  // KPI metrics
  const metrics = useMemo(() => {
    let imageCount = 0;
    let videoCount = 0;
    let pendingCount = 0;
    let syncedCount = 0;
    let capturedCount = 0;
    let totalMb = 0;

    for (const item of media) {
      const meta = resolveMediaMeta(item);
      if (meta.isVideo) videoCount += 1;
      else imageCount += 1;
      if (meta.approvalStatus === 'pending') pendingCount += 1;
      if (meta.approvalStatus === 'approved' && meta.syncedToProduct) syncedCount += 1;
      if (meta.source === 'camera' || meta.source === 'screenshot') capturedCount += 1;
      totalMb += parseSizeToMb(item.sizeLabel);
    }

    return {
      total: media.length,
      imageCount,
      videoCount,
      pendingCount,
      syncedCount,
      capturedCount,
      totalMb,
    };
  }, [media]);

  const categoryBreakdown = useMemo(() => {
    return CATEGORY_CATALOG.map((cat) => {
      const count = media.filter((m) => m.category === cat.id).length;
      const pct = media.length > 0 ? Math.round((count / media.length) * 100) : 0;
      return { ...cat, count, pct };
    });
  }, [media]);

  const tagInventory = useMemo(() => {
    const counts = new Map<string, number>();
    media.forEach((m) => {
      m.tags.forEach((t) => {
        const key = t.trim();
        if (!key) return;
        counts.set(key, (counts.get(key) || 0) + 1);
      });
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [media]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return media.filter((m) => {
      const meta = resolveMediaMeta(m);
      if (workflowView === 'review' && meta.approvalStatus !== 'pending') return false;
      if (workflowView === 'synced' && !(meta.approvalStatus === 'approved' && meta.syncedToProduct)) {
        return false;
      }
      if (mediaTypeFilter === 'image' && meta.isVideo) return false;
      if (mediaTypeFilter === 'video' && !meta.isVideo) return false;
      if (sourceFilter !== 'ALL' && meta.source !== sourceFilter) return false;
      if (catFilter !== 'ALL' && m.category !== catFilter) return false;
      if (folder !== 'ALL' && m.folder !== folder) return false;
      if (activeTag && !m.tags.some((t) => t.toLowerCase() === activeTag.toLowerCase())) {
        return false;
      }
      if (
        q &&
        !m.filename.toLowerCase().includes(q) &&
        !(m.linkedSku || '').toLowerCase().includes(q) &&
        !(m.linkedProductName || '').toLowerCase().includes(q) &&
        !(m.reviewNote || '').toLowerCase().includes(q) &&
        !m.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [
    media,
    workflowView,
    mediaTypeFilter,
    sourceFilter,
    catFilter,
    folder,
    activeTag,
    deferredQuery,
  ]);

  const visibleSelectedIds = useMemo(() => {
    const visibleSet = new Set(filtered.map((a) => a.id));
    return selectedIds.filter((id) => visibleSet.has(id));
  }, [filtered, selectedIds]);

  const visibleSelectedSet = useMemo(() => new Set(visibleSelectedIds), [visibleSelectedIds]);

  const allVisibleSelected =
    filtered.length > 0 && visibleSelectedIds.length === filtered.length;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((a) => a.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const hasActiveFilters =
    mediaTypeFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    catFilter !== 'ALL' ||
    folder !== 'ALL' ||
    Boolean(activeTag) ||
    Boolean(query.trim());

  const resetAllFilters = () => {
    setMediaTypeFilter('ALL');
    setSourceFilter('ALL');
    setCatFilter('ALL');
    setFolder('ALL');
    setActiveTag('');
    setQuery('');
  };

  const openAssetInspector = (asset: MediaAsset) => {
    setActiveAssetId(asset.id);
    const matchedProduct =
      products.find((p) => p.id === asset.syncedProductId) ||
      products.find((p) => p.sku === asset.linkedSku);
    setTargetProductId(matchedProduct?.id || products[0]?.id || '');
    setSetAsPrimary(true);
    setReviewNote(asset.reviewNote || '');
    setEditCategory(asset.category);
    setEditFolder(asset.folder);
    setEditTags(asset.tags.join(', '));
  };

  const openCapture = (mode: CaptureModalMode) => {
    setCaptureMode(mode);
    setCaptureOpen(true);
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const derivedPath =
      newFolderPath.trim() ||
      `custom/${newFolderName
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}/`;

    addMediaFolder({
      name: newFolderName,
      path: derivedPath,
      description: newFolderDesc,
      autoRule: newFolderRule,
    });
    setNewFolderName('');
    setNewFolderPath('');
    setNewFolderDesc('');
    setNewFolderRule('');
    setNewFolderOpen(false);
  };

  const handleApplyBulkFolder = () => {
    if (visibleSelectedIds.length === 0) return;
    bulkUpdateMedia(visibleSelectedIds, { folder: bulkFolder });
    setSelectedIds([]);
  };

  const handleApplyBulkCategory = () => {
    if (visibleSelectedIds.length === 0) return;
    bulkUpdateMedia(visibleSelectedIds, { category: bulkCategory });
    setSelectedIds([]);
  };

  const handleApplyBulkTag = () => {
    if (visibleSelectedIds.length === 0 || !bulkTagInput.trim()) return;
    const tags = bulkTagInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (tags.length === 0) return;
    bulkUpdateMedia(visibleSelectedIds, { addTags: tags });
    setBulkTagInput('');
  };

  const activeMeta = activeAsset ? resolveMediaMeta(activeAsset) : null;
  const activeSyncedProduct = activeAsset
    ? products.find((p) => p.id === activeAsset.syncedProductId) ||
      products.find((p) => p.sku === activeAsset.linkedSku)
    : undefined;

  return (
    <div className="space-y-5 page-enter">
      {/* Header & Direct Capture Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display font-bold text-[20px] sm:text-[24px] text-on-surface tracking-tight">
            Kho lưu trữ Media
          </h1>
          <p className="text-[12px] sm:text-[13px] text-on-surface-variant mt-0.5">
            Lưu trữ, tổ chức thư mục, phân loại &amp; lọc ảnh/video chụp từ Camera và màn hình nhanh, sẵn sàng duyệt và đồng bộ vào Product Management.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openCapture('camera_photo')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            Chụp Camera / Quay Video
          </button>
          <button
            type="button"
            onClick={() => openCapture('screenshot')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-primary/40 bg-primary-container/50 text-primary text-[13px] font-semibold hover:bg-primary-container transition-colors whitespace-nowrap"
          >
            <MonitorSmartphone className="w-4 h-4" />
            Chụp màn hình nhanh
          </button>
          <button
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-on-surface text-[13px] font-medium hover:bg-surface-container-low transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Tải tệp / URL
          </button>
        </div>
      </div>

      {/* Single-Elevation Horizontal KPI Strip */}
      <div className="bg-surface border border-outline-variant rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-outline-variant">
        <button
          type="button"
          onClick={() => {
            setWorkflowView('all');
            setSourceFilter('ALL');
          }}
          className="text-left p-4 hover:bg-surface-container-low/60 transition-colors"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-on-surface-variant">
            <span>Tổng kho lưu trữ</span>
            <Images className="w-4 h-4 text-primary" />
          </div>
          <div className="mt-1.5 font-display font-bold text-[24px] leading-none text-on-surface tabular-nums">
            {metrics.total}
          </div>
          <div className="mt-1.5 text-[11px] text-on-surface-variant font-mono tabular-nums">
            {metrics.imageCount} ảnh · {metrics.videoCount} video · {metrics.totalMb.toFixed(1)} MB
          </div>
        </button>

        <Link
          href="/media/review"
          className="text-left p-4 hover:bg-amber-50/40 transition-colors block"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-on-surface-variant">
            <span>Chờ duyệt mẫu</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 font-display font-bold text-[24px] leading-none text-amber-700 tabular-nums">
            {metrics.pendingCount}
          </div>
          <div className="mt-1.5 text-[11px] text-primary font-medium inline-flex items-center gap-1">
            Mở trạm duyệt mẫu
            <ArrowUpRight className="w-3 h-3" />
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setWorkflowView('synced')}
          className={`text-left p-4 hover:bg-emerald-50/40 transition-colors ${
            workflowView === 'synced' ? 'bg-emerald-50/40' : ''
          }`}
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-on-surface-variant">
            <span>Đã duyệt &amp; Đồng bộ SP</span>
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-1.5 font-display font-bold text-[24px] leading-none text-emerald-700 tabular-nums">
            {metrics.syncedCount}
          </div>
          <div className="mt-1.5 text-[11px] text-on-surface-variant">
            Đã sao lưu vào Product Management
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setWorkflowView('all');
            setSourceFilter((prev) => (prev === 'camera' ? 'screenshot' : 'camera'));
          }}
          className="text-left p-4 hover:bg-surface-container-low/60 transition-colors"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-on-surface-variant">
            <span>Ghi nhận trực tiếp</span>
            <Video className="w-4 h-4 text-secondary" />
          </div>
          <div className="mt-1.5 font-display font-bold text-[24px] leading-none text-on-surface tabular-nums">
            {metrics.capturedCount}
          </div>
          <div className="mt-1.5 text-[11px] text-on-surface-variant">
            Từ Camera phần mềm &amp; Chụp màn hình
          </div>
        </button>
      </div>

      {/* Unified Toolbar: Workflow Tabs + Multi-Axis Filters + Grid/Table Switch */}
      <div className="bg-surface border border-outline-variant rounded-md p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Workflow Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all' as const, label: 'Tất cả kho lưu trữ', count: metrics.total },
              { id: 'review' as const, label: 'Chờ duyệt mẫu', count: metrics.pendingCount },
              { id: 'synced' as const, label: 'Đã duyệt & Đồng bộ SP', count: metrics.syncedCount },
            ].map((t) => {
              const active = workflowView === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setWorkflowView(t.id)}
                  className={`h-8 px-3 rounded-md text-[12px] font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-white/85' : 'text-on-surface-variant'
                    }`}
                  >
                    ({t.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {/* Search */}
            <div className="relative flex-1 lg:w-72">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên tệp, SKU, sản phẩm, nhãn..."
                className="w-full h-9 pl-9 pr-3 rounded-md border border-outline-variant bg-surface-container-low text-[13px] focus:outline-none focus:bg-surface focus:border-primary"
              />
            </div>

            {/* Grid vs Bulk Table View Toggle */}
            <div className="inline-flex rounded-md border border-outline-variant bg-surface-container-low p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setDisplayMode('grid')}
                title="Xem dạng lưới ảnh"
                className={`inline-flex items-center gap-1 h-8 px-2.5 rounded text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  displayMode === 'grid'
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Lưới</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('table')}
                title="Xem dạng bảng phân loại nhanh"
                className={`inline-flex items-center gap-1 h-8 px-2.5 rounded text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  displayMode === 'table'
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Phân loại</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filter Row: Media Type, Capture Source, Category */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-outline-variant">
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-on-surface-variant mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Lọc:
          </span>

          <div className="inline-flex rounded-md border border-outline-variant bg-surface-container-low p-0.5">
            {[
              { id: 'ALL' as const, label: 'Tất cả' },
              { id: 'image' as const, label: 'Hình ảnh' },
              { id: 'video' as const, label: 'Video' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMediaTypeFilter(opt.id)}
                className={`h-7 px-2.5 rounded text-[12px] font-semibold transition-colors ${
                  mediaTypeFilter === opt.id
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Lọc theo nguồn ghi nhận"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
            className="h-8 px-2.5 rounded-md border border-outline-variant bg-surface text-[12px] font-medium text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="ALL">Tất cả nguồn ghi nhận</option>
            <option value="camera">Camera phần mềm</option>
            <option value="screenshot">Chụp màn hình nhanh</option>
            <option value="upload">Tải lên / URL</option>
          </select>

          <select
            aria-label="Lọc theo nhóm phân loại"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'ALL' | MediaCategory)}
            className="h-8 px-2.5 rounded-md border border-outline-variant bg-surface text-[12px] font-medium text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="ALL">Tất cả nhóm phân loại</option>
            {CATEGORY_CATALOG.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          {activeTag && (
            <button
              type="button"
              onClick={() => setActiveTag('')}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-primary-container text-primary text-[12px] font-semibold"
            >
              <Tag className="w-3 h-3" />
              {activeTag}
              <X className="w-3 h-3 ml-0.5" />
            </button>
          )}

          <div className="ml-auto flex items-center gap-2">
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-outline-variant bg-surface text-[12px] font-medium text-on-surface-variant hover:text-on-surface"
              >
                {allVisibleSelected ? (
                  <CheckSquare className="w-3.5 h-3.5 text-primary" />
                ) : (
                  <Square className="w-3.5 h-3.5" />
                )}
                <span>{allVisibleSelected ? 'Bỏ chọn tất cả' : 'Chọn nhiều tệp'}</span>
              </button>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md text-[12px] font-medium text-on-surface-variant hover:text-primary"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Xóa bộ lọc
              </button>
            )}
          </div>
        </div>

        {/* Bulk Classification & Move Bar (active whenever >= 1 file is selected) */}
        {visibleSelectedIds.length > 0 && (
          <div className="pt-3 border-t border-outline-variant flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-semibold text-primary tabular-nums mr-1">
              Đã chọn {visibleSelectedIds.length} tệp:
            </span>

            <div className="inline-flex items-center gap-1">
              <select
                aria-label="Chọn thư mục đích"
                value={bulkFolder}
                onChange={(e) => setBulkFolder(e.target.value)}
                className="h-8 px-2 rounded-md border border-outline bg-surface font-mono text-[11px]"
              >
                {allFolders.map((f) => (
                  <option key={f.id} value={f.path}>
                    {f.path}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleApplyBulkFolder}
                className="h-8 px-2.5 rounded-md bg-primary text-on-primary text-[11px] font-semibold hover:bg-secondary whitespace-nowrap"
              >
                Chuyển thư mục
              </button>
            </div>

            <div className="inline-flex items-center gap-1">
              <select
                aria-label="Chọn nhóm phân loại mới"
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value as MediaCategory)}
                className="h-8 px-2 rounded-md border border-outline bg-surface text-[11px]"
              >
                {CATEGORY_CATALOG.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleApplyBulkCategory}
                className="h-8 px-2.5 rounded-md border border-outline bg-surface text-[11px] font-semibold text-on-surface hover:bg-surface-container whitespace-nowrap"
              >
                Đổi phân loại
              </button>
            </div>

            <div className="inline-flex items-center gap-1">
              <input
                value={bulkTagInput}
                onChange={(e) => setBulkTagInput(e.target.value)}
                placeholder="Gắn nhãn mới..."
                className="h-8 w-32 px-2 rounded-md border border-outline bg-surface text-[11px] focus:outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={handleApplyBulkTag}
                className="h-8 px-2.5 rounded-md border border-outline bg-surface text-[11px] font-semibold text-on-surface hover:bg-surface-container whitespace-nowrap"
              >
                Gắn nhãn
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => {
                  bulkDeleteMedia(visibleSelectedIds);
                  setSelectedIds([]);
                }}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-red-300 bg-surface text-red-700 text-[11px] font-semibold hover:bg-red-50 whitespace-nowrap transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa đã chọn ({visibleSelectedIds.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="h-8 px-2 text-[11px] text-on-surface-variant hover:text-on-surface"
              >
                Hủy chọn
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Split: Integrated Folder & Classification Rail + Archive Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Mobile & Tablet Toggle for Folder/Category/Tag Rail */}
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => setMobileRailOpen((o) => !o)}
            aria-expanded={mobileRailOpen}
            className="w-full h-10 px-3.5 rounded-md bg-surface border border-outline-variant flex items-center justify-between gap-2 text-[13px] font-semibold text-on-surface hover:bg-surface-container-low transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0 truncate">
              <Folder className="w-4 h-4 text-primary shrink-0" />
              <span className="truncate">
                Thư mục &amp; Nhãn
                {folder !== 'ALL' ? ` · ${folder}` : ''}
                {activeTag ? ` · #${activeTag}` : ''}
              </span>
            </span>
            <span className="text-[11px] font-medium text-primary shrink-0">
              {mobileRailOpen ? 'Thu gọn' : 'Mở bộ lọc'}
            </span>
          </button>
        </div>

        {/* Left Sidebar: Folders + Category Breakdown + Tag Management */}
        <aside className={`${mobileRailOpen ? 'block' : 'hidden lg:block'} lg:col-span-3 space-y-4`}>
          {/* 1. Folders Tree with Create / Delete */}
          <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-outline-variant bg-surface-container-low/40 flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-on-surface">
                Thư mục lưu trữ ({allFolders.length})
              </span>
              <button
                type="button"
                onClick={() => setNewFolderOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Tạo mới
              </button>
            </div>

            <div className="p-2 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setFolder('ALL');
                  setSelectedIds([]);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-left transition-colors ${
                  folder === 'ALL'
                    ? 'bg-primary-container text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-2 text-[12px] truncate">
                  <Folder className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Tất cả thư mục</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] shrink-0">
                  {media.length}
                </span>
              </button>

              {allFolders.map((fld) => {
                const st = folderStats.get(fld.path) || { total: 0, totalMb: 0 };
                const active = folder === fld.path;
                return (
                  <div
                    key={fld.id}
                    onClick={() => {
                      setFolder(fld.path);
                      setSelectedIds([]);
                    }}
                    className={`group px-2.5 py-2 rounded-md cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                      active
                        ? 'bg-primary-container text-primary'
                        : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[12px] font-semibold truncate">
                        <Folder className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{fld.name}</span>
                      </div>
                      <div className="pl-5.5 font-mono text-[10px] opacity-85 truncate">
                        {fld.path}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 pt-0.5">
                      <span className="font-mono tabular-nums text-[11px] font-medium">
                        {st.total}
                      </span>
                      {!fld.isSystem && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteMediaFolder(fld.id);
                            if (folder === fld.path) setFolder('ALL');
                          }}
                          aria-label={`Xóa thư mục ${fld.path}`}
                          className="p-0.5 rounded opacity-100 lg:opacity-0 lg:group-hover:opacity-100 text-on-surface-variant hover:text-red-700 transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Classification Categories Breakdown */}
          <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-outline-variant bg-surface-container-low/40 flex items-center justify-between">
              <span className="text-[12px] font-semibold text-on-surface">
                Nhóm phân loại
              </span>
              {catFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setCatFilter('ALL')}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  Tất cả
                </button>
              )}
            </div>
            <div className="p-3 space-y-2.5">
              {categoryBreakdown.map((cat) => {
                const active = catFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCatFilter(active ? 'ALL' : cat.id)}
                    className={`w-full text-left space-y-1 p-1.5 -m-1.5 rounded transition-colors ${
                      active ? 'bg-primary-container/50' : 'hover:bg-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span
                        className={`truncate ${
                          active ? 'font-semibold text-primary' : 'text-on-surface'
                        }`}
                      >
                        {cat.label}
                      </span>
                      <span className="font-mono text-[11px] text-on-surface-variant tabular-nums shrink-0">
                        {cat.count} ({cat.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface-container overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-200"
                        style={{ width: `${cat.pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Tag Taxonomy Manager (Filter, Rename, Remove) */}
          <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-outline-variant bg-surface-container-low/40 flex items-center justify-between">
              <span className="text-[12px] font-semibold text-on-surface flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-on-surface-variant" />
                Nhãn phân loại ({tagInventory.length})
              </span>
            </div>
            <div className="divide-y divide-outline-variant max-h-64 overflow-y-auto">
              {tagInventory.length === 0 ? (
                <div className="p-4 text-center text-[11px] text-on-surface-variant">
                  Chưa có nhãn nào
                </div>
              ) : (
                tagInventory.map(([tag, count]) => {
                  const selected = activeTag.toLowerCase() === tag.toLowerCase();
                  const isEditing = editingTag === tag;
                  return (
                    <div
                      key={tag}
                      className={`px-3 py-1.5 flex items-center justify-between gap-2 transition-colors ${
                        selected ? 'bg-primary-container/50' : 'hover:bg-surface-container-low'
                      }`}
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            renameMediaTag(tag, editingTagValue);
                            if (selected) setActiveTag(editingTagValue.trim());
                            setEditingTag(null);
                          }}
                          className="flex items-center gap-1 flex-1"
                        >
                          <input
                            autoFocus
                            value={editingTagValue}
                            onChange={(e) => setEditingTagValue(e.target.value)}
                            className="h-6 px-2 rounded border border-primary bg-surface font-mono text-[11px] flex-1 min-w-0 focus:outline-none"
                          />
                          <button
                            type="submit"
                            aria-label="Lưu nhãn"
                            className="p-1 rounded bg-primary text-on-primary"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTag(null)}
                            aria-label="Hủy"
                            className="p-1 rounded text-on-surface-variant hover:bg-surface-container"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveTag(selected ? '' : tag)}
                            className={`text-left font-mono text-[11px] truncate flex-1 ${
                              selected
                                ? 'font-semibold text-primary'
                                : 'text-on-surface hover:text-primary'
                            }`}
                          >
                            {tag}
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
                              {count}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTag(tag);
                                setEditingTagValue(tag);
                              }}
                              aria-label={`Đổi tên nhãn ${tag}`}
                              className="p-1 rounded text-on-surface-variant hover:text-primary"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteMediaTag(tag);
                                if (selected) setActiveTag('');
                              }}
                              aria-label={`Gỡ nhãn ${tag}`}
                              className="p-1 rounded text-on-surface-variant hover:text-red-700"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Right Main Workspace: Folder Context Banner + Grid or Inline-Classification Table */}
        <section className="lg:col-span-9 space-y-3.5">
          {/* Active Folder Context Strip (shown when viewing a specific folder) */}
          {activeFolderConfig && (
            <div className="bg-surface border border-outline-variant rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px]">
                  <span className="font-display font-bold text-on-surface">
                    {activeFolderConfig.name}
                  </span>
                  <span aria-hidden="true" className="text-on-surface-variant">·</span>
                  <span className="font-mono text-[12px] text-primary">
                    {activeFolderConfig.path}
                  </span>
                </div>
                <div className="text-[12px] text-on-surface-variant mt-0.5">
                  {activeFolderConfig.description}
                  {activeFolderConfig.autoRule ? ` — ${activeFolderConfig.autoRule}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFolder('ALL')}
                className="text-[12px] font-medium text-on-surface-variant hover:text-primary shrink-0"
              >
                Xem tất cả thư mục
              </button>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="bg-surface border border-outline-variant rounded-md p-10 text-center space-y-3">
              <div className="text-[14px] font-semibold text-on-surface">
                Không tìm thấy hình ảnh hoặc video nào phù hợp
              </div>
              <p className="text-[12px] text-on-surface-variant max-w-md mx-auto">
                Thử đổi thư mục, nhóm phân loại hoặc chụp ảnh Camera, quay Video mẫu và chụp màn hình nhanh để thêm vào kho lưu trữ.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="h-8 px-3 rounded-md border border-outline bg-surface text-[12px] font-semibold hover:bg-surface-container"
                  >
                    Đặt lại bộ lọc
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openCapture('camera_photo')}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Chụp / Quay ngay
                </button>
              </div>
            </div>
          ) : displayMode === 'grid' ? (
            /* Grid View */
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((asset) => {
                const meta = resolveMediaMeta(asset);
                const statusInfo = approvalInfo(meta.approvalStatus, meta.syncedToProduct);
                const StatusIcon = statusInfo.icon;
                const isSelected = visibleSelectedSet.has(asset.id);

                return (
                  <div
                    key={asset.id}
                    onClick={() => openAssetInspector(asset)}
                    className={`cv-auto-card group bg-surface border rounded-md overflow-hidden cursor-pointer transition-colors flex flex-col ${
                      isSelected
                        ? 'border-primary ring-1 ring-primary/30'
                        : 'border-outline-variant hover:border-primary/60'
                    }`}
                  >
                    {/* Preview Container */}
                    <div className="relative h-44 bg-neutral-950 overflow-hidden">
                      {asset.image ? (
                        <FallbackImage
                          src={asset.image}
                          alt={asset.filename}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/60">
                          <Film className="w-9 h-9" />
                        </div>
                      )}

                      {meta.isVideo && (
                        <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                          <div className="w-11 h-11 rounded-full bg-black/65 border border-white/40 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </div>
                        </div>
                      )}

                      {/* Top-left selection checkbox */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectOne(asset.id);
                        }}
                        aria-label={`Chọn ${asset.filename}`}
                        className={`absolute top-2 left-2 w-7 h-7 rounded flex items-center justify-center transition-opacity ${
                          isSelected
                            ? 'bg-primary text-white opacity-100'
                            : 'bg-black/60 text-white opacity-90 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100'
                        }`}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      {/* Top-right inline delete button / confirmation */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-2 right-2 flex items-center gap-1"
                      >
                        {confirmDeleteId === asset.id ? (
                          <div className="flex items-center gap-1 rounded bg-surface/95 border border-outline-variant px-1.5 py-1 shadow-sm">
                            <button
                              type="button"
                              onClick={() => {
                                deleteMediaAsset(asset.id);
                                setSelectedIds((prev) => prev.filter((id) => id !== asset.id));
                                setConfirmDeleteId(null);
                              }}
                              className="h-6 px-2 rounded bg-error text-on-error text-[11px] font-semibold hover:opacity-90"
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
                            onClick={() => setConfirmDeleteId(asset.id)}
                            title="Xóa ảnh/video không phù hợp"
                            aria-label={`Xóa ${asset.filename}`}
                            className="w-7 h-7 rounded bg-black/60 text-white hover:bg-red-700 flex items-center justify-center opacity-90 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Bottom scrim with format & duration/size */}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 py-2 flex items-center justify-between text-[10px] font-mono text-white">
                        <span>
                          {asset.formatLabel} · {sourceLabel(meta.source)}
                        </span>
                        <span className="tabular-nums">
                          {meta.isVideo && asset.durationLabel
                            ? `${asset.durationLabel} · ${asset.sizeLabel}`
                            : asset.sizeLabel}
                        </span>
                      </div>
                    </div>

                    {/* Unboxed Metadata Body */}
                    <div className="p-3.5 space-y-1.5 flex-1 flex flex-col">
                      <div className="font-mono text-[12px] font-semibold text-on-surface truncate">
                        {asset.filename}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${statusInfo.textClass}`}
                        >
                          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                          {statusInfo.label}
                        </span>
                        <span className="font-mono text-on-surface-variant tabular-nums shrink-0">
                          {asset.uploadedAt}
                        </span>
                      </div>

                      <div className="text-[11px] text-on-surface-variant truncate">
                        <span>{asset.categoryLabel}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono">{asset.folder}</span>
                        {asset.uploadedBy && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{asset.uploadedBy}</span>
                          </>
                        )}
                      </div>

                      <div className="text-[11px] truncate pt-0.5">
                        {asset.linkedSku ? (
                          <span className="font-mono text-primary font-medium">
                            {asset.linkedSku} — {asset.linkedProductName}
                          </span>
                        ) : (
                          <span className="text-on-surface-variant">Chưa gắn sản phẩm đồng bộ</span>
                        )}
                      </div>

                      {asset.tags.length > 0 && (
                        <div className="text-[11px] text-on-surface-variant/85 truncate pt-1 mt-auto">
                          {asset.tags.slice(0, 4).join(' · ')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* High-Density Inline-Classification Table View */
            <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-container-low/60 text-[11px] font-semibold text-on-surface-variant">
                      <th className="py-2.5 pl-4 pr-2 w-9">
                        <button
                          type="button"
                          onClick={toggleSelectAll}
                          aria-label="Chọn tất cả"
                          className="text-on-surface-variant hover:text-primary"
                        >
                          {allVisibleSelected ? (
                            <CheckSquare className="w-4 h-4 text-primary" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </th>
                      <th className="py-2.5 px-3">Tệp Media</th>
                      <th className="py-2.5 px-3">Phân loại</th>
                      <th className="py-2.5 px-3">Thư mục</th>
                      <th className="py-2.5 px-3">Trạng thái duyệt</th>
                      <th className="py-2.5 px-3 text-right">Dung lượng</th>
                      <th className="py-2.5 pr-4 pl-2 text-right">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant text-[12px]">
                    {filtered.map((asset) => {
                      const meta = resolveMediaMeta(asset);
                      const statusInfo = approvalInfo(meta.approvalStatus, meta.syncedToProduct);
                      const StatusIcon = statusInfo.icon;
                      const checked = visibleSelectedSet.has(asset.id);

                      return (
                        <tr
                          key={asset.id}
                          className={`transition-colors ${
                            checked
                              ? 'bg-primary-container/30'
                              : 'hover:bg-surface-container-low/60'
                          }`}
                        >
                          <td className="py-2.5 pl-4 pr-2">
                            <button
                              type="button"
                              onClick={() => toggleSelectOne(asset.id)}
                              aria-label={`Chọn ${asset.filename}`}
                              className="text-on-surface-variant hover:text-primary"
                            >
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-primary" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => openAssetInspector(asset)}
                              className="flex items-center gap-2.5 text-left group"
                            >
                              <div className="relative w-11 h-9 rounded overflow-hidden bg-neutral-950 border border-outline-variant shrink-0">
                                <FallbackImage
                                  src={asset.image}
                                  alt={asset.filename}
                                  className="w-full h-full object-cover"
                                />
                                {meta.isVideo && (
                                  <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                                    <Play className="w-3 h-3 fill-current" />
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-mono font-semibold text-on-surface group-hover:text-primary truncate max-w-[200px]">
                                  {asset.filename}
                                </div>
                                <div className="text-[11px] text-on-surface-variant truncate">
                                  {meta.isVideo ? 'Video' : 'Ảnh'} · {sourceLabel(meta.source)}
                                  {asset.uploadedBy ? ` · ${asset.uploadedBy}` : ''}
                                  {asset.linkedSku ? ` · ${asset.linkedSku}` : ''}
                                </div>
                              </div>
                            </button>
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Phân loại cho ${asset.filename}`}
                              value={asset.category}
                              onChange={(e) => {
                                const nextCat = e.target.value as MediaCategory;
                                updateMediaAsset(asset.id, {
                                  category: nextCat,
                                  categoryLabel:
                                    meta.isVideo && nextCat === 'actual'
                                      ? 'Video thực tế'
                                      : CATEGORY_LABELS[nextCat],
                                });
                              }}
                              className="h-7 px-2 rounded border border-outline-variant bg-surface text-[12px] text-on-surface focus:outline-none focus:border-primary"
                            >
                              {CATEGORY_CATALOG.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Thư mục cho ${asset.filename}`}
                              value={asset.folder}
                              onChange={(e) =>
                                updateMediaAsset(asset.id, { folder: e.target.value })
                              }
                              className="h-7 px-2 rounded border border-outline-variant bg-surface font-mono text-[11px] text-on-surface focus:outline-none focus:border-primary"
                            >
                              {allFolders.map((f) => (
                                <option key={f.id} value={f.path}>
                                  {f.path}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${statusInfo.textClass}`}
                            >
                              <StatusIcon className="w-3.5 h-3.5" />
                              {statusInfo.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[11px] text-on-surface-variant tabular-nums whitespace-nowrap">
                            {asset.sizeLabel}
                          </td>
                          <td className="py-2.5 pr-4 pl-2 text-right whitespace-nowrap">
                            {confirmDeleteId === asset.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteMediaAsset(asset.id);
                                    setSelectedIds((prev) => prev.filter((id) => id !== asset.id));
                                    setConfirmDeleteId(null);
                                  }}
                                  className="h-6 px-2 rounded bg-error text-on-error text-[11px] font-semibold hover:opacity-90"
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
                                onClick={() => setConfirmDeleteId(asset.id)}
                                title="Xóa tệp không phù hợp"
                                aria-label={`Xóa ${asset.filename}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:text-error hover:bg-red-50 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Create New Folder Modal */}
      <AnimatePresence>
        {newFolderOpen && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setNewFolderOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/60 flex items-center justify-center p-4"
          >
            <m.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-surface rounded-lg border border-outline-variant shadow-xl overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-display font-bold text-[15px] text-on-surface">
                  Tạo thư mục lưu trữ mới
                </h3>
                <button
                  type="button"
                  onClick={() => setNewFolderOpen(false)}
                  aria-label="Đóng"
                  className="p-1 rounded text-on-surface-variant hover:bg-surface-container"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleCreateFolder} className="p-5 space-y-3.5">
                <label className="block">
                  <span className="text-[12px] font-semibold text-on-surface">
                    Tên hiển thị thư mục *
                  </span>
                  <input
                    required
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="VD: Showroom Quận 2 / Dự án Phú Quốc"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-semibold text-on-surface">
                    Đường dẫn thư mục (tùy chọn)
                  </span>
                  <input
                    value={newFolderPath}
                    onChange={(e) => setNewFolderPath(e.target.value)}
                    placeholder="VD: projects/phu-quoc/"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface font-mono text-[12px] focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-semibold text-on-surface">
                    Mô tả mục đích lưu trữ
                  </span>
                  <input
                    value={newFolderDesc}
                    onChange={(e) => setNewFolderDesc(e.target.value)}
                    placeholder="VD: Ảnh bàn giao đèn và nội thất khu nghỉ dưỡng"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-semibold text-on-surface">
                    Quy tắc lưu / ghi chú nguồn
                  </span>
                  <input
                    value={newFolderRule}
                    onChange={(e) => setNewFolderRule(e.target.value)}
                    placeholder="VD: Phân loại theo dự án khách sạn"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </label>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setNewFolderOpen(false)}
                    className="h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium hover:bg-surface-container-low"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
                  >
                    <Plus className="w-4 h-4" />
                    Tạo thư mục
                  </button>
                </div>
              </form>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Capture Modal (lazy-loaded on demand) */}
      {captureOpen && (
        <MediaCaptureModal
          open={captureOpen}
          initialMode={captureMode}
          products={productOptions}
          onClose={() => setCaptureOpen(false)}
          onSaveToMedia={(newAsset) => {
            addMediaAsset({
              ...newAsset,
              folder: folder !== 'ALL' ? folder : newAsset.folder,
            });
          }}
        />
      )}

      {/* Asset Inspector, Classification & Backup Sync Modal */}
      <AnimatePresence>
        {activeAsset && activeMeta && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveAssetId(null)}
            className="fixed inset-0 z-50 bg-sidebar/65 flex items-center justify-center p-2 sm:p-4 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
          >
            <m.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl bg-surface rounded-lg border border-outline-variant shadow-xl overflow-hidden max-h-[94dvh] flex flex-col"
            >
              {/* Modal Header */}
              <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between gap-3 bg-surface-container-low">
                <div className="min-w-0 flex items-center gap-2.5">
                  <span className="font-mono text-[13px] font-bold text-on-surface truncate">
                    {activeAsset.filename}
                  </span>
                  <span aria-hidden="true" className="text-on-surface-variant">·</span>
                  {(() => {
                    const info = approvalInfo(
                      activeMeta.approvalStatus,
                      activeMeta.syncedToProduct
                    );
                    const Icon = info.icon;
                    return (
                      <span
                        className={`inline-flex items-center gap-1 text-[12px] font-semibold shrink-0 ${info.textClass}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {info.label}
                      </span>
                    );
                  })()}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveAssetId(null)}
                  aria-label="Đóng"
                  className="p-1.5 rounded-md text-on-surface-variant hover:bg-surface-container"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto flex-1">
                {/* Left: Media Viewer */}
                <div className="lg:col-span-6 bg-neutral-950 flex flex-col justify-between min-h-[280px]">
                  <div className="flex-1 flex items-center justify-center p-3">
                    {activeMeta.isVideo && activeAsset.videoUrl ? (
                      <video
                        src={activeAsset.videoUrl}
                        poster={activeAsset.image || undefined}
                        controls
                        className="max-h-[420px] w-full object-contain rounded"
                      />
                    ) : activeMeta.isVideo ? (
                      <div className="relative w-full h-72 rounded overflow-hidden">
                        <FallbackImage
                          src={activeAsset.image}
                          alt={activeAsset.filename}
                          className="w-full h-full object-cover opacity-85"
                        />
                        <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center text-white p-4 text-center gap-2">
                          <div className="w-12 h-12 rounded-full bg-white/15 border border-white/40 flex items-center justify-center">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </div>
                          <div className="text-[13px] font-semibold">
                            Video mẫu ({activeAsset.durationLabel || activeAsset.formatLabel})
                          </div>
                        </div>
                      </div>
                    ) : (
                      <FallbackImage
                        src={activeAsset.image}
                        alt={activeAsset.filename}
                        className="max-h-[420px] w-auto max-w-full object-contain"
                      />
                    )}
                  </div>

                  <div className="px-4 py-2.5 bg-black/70 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/80 font-mono">
                    <span>
                      {activeAsset.formatLabel} · {sourceLabel(activeMeta.source)} · {activeAsset.sizeLabel}
                    </span>
                    <span>Lưu: {activeAsset.uploadedAt}</span>
                  </div>
                </div>

                {/* Right: Approval, Sync to Product & Classification */}
                <div className="lg:col-span-6 p-5 space-y-5 overflow-y-auto">
                  {/* Section 1: Sample Approval & Backup Sync */}
                  <div className="rounded-md border border-outline-variant bg-surface-container-low/50 p-4 space-y-3">
                    <h3 className="font-display font-bold text-[14px] text-on-surface flex items-center gap-1.5">
                      <RefreshCw className="w-4 h-4 text-primary" />
                      Duyệt mẫu &amp; Đồng bộ vào Product Management
                    </h3>

                    <label className="block">
                      <span className="text-[12px] font-semibold text-on-surface">
                        Sản phẩm đích để đồng bộ sao lưu
                      </span>
                      <select
                        value={targetProductId}
                        onChange={(e) => setTargetProductId(e.target.value)}
                        className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    {!activeMeta.isVideo && (
                      <label className="flex items-center gap-2 text-[12px] text-on-surface cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={setAsPrimary}
                          onChange={(e) => setSetAsPrimary(e.target.checked)}
                          className="rounded border-outline text-primary focus:ring-primary"
                        />
                        <span>Đặt làm ảnh thực tế chính của sản phẩm khi đồng bộ</span>
                      </label>
                    )}

                    <label className="block">
                      <span className="text-[12px] font-semibold text-on-surface">
                        Ghi chú duyệt mẫu / lý do từ chối
                      </span>
                      <input
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="VD: Ánh sáng rõ, đúng màu hoàn thiện thực tế..."
                        className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                      />
                    </label>

                    {activeMeta.syncedToProduct && activeSyncedProduct && (
                      <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-[12px] text-emerald-900">
                        <span className="truncate">
                          Đã sao lưu vào <strong className="font-mono">{activeSyncedProduct.sku}</strong>
                          {activeAsset.syncedAt ? ` (${activeAsset.syncedAt})` : ''}
                        </span>
                        <Link
                          href={`/products/${activeSyncedProduct.id}`}
                          onClick={() => setActiveAssetId(null)}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline shrink-0"
                        >
                          Mở sản phẩm
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!targetProductId}
                        onClick={() => {
                          if (!targetProductId) return;
                          approveAndSyncMediaToProduct(activeAsset.id, targetProductId, {
                            setAsPrimary,
                            note: reviewNote.trim() || undefined,
                          });
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-md bg-emerald-700 text-white text-[12px] font-semibold hover:bg-emerald-800 transition-colors disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" />
                        {activeMeta.syncedToProduct
                          ? 'Đồng bộ lại vào Sản phẩm'
                          : 'Duyệt & Đồng bộ vào Sản phẩm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          reviewMediaAsset(
                            activeAsset.id,
                            'rejected',
                            reviewNote.trim() || 'Cần chụp/quay lại cho rõ hơn'
                          );
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-error/40 bg-surface text-error text-[12px] font-semibold hover:bg-error/10 transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Từ chối
                      </button>
                    </div>
                  </div>

                  {/* Section 2: Editable Storage Classification */}
                  <div className="space-y-3 pt-1">
                    <div className="text-[12px] font-bold text-on-surface">
                      Phân loại &amp; Thư mục lưu trữ
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-[12px] text-on-surface-variant">Phân loại</span>
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as MediaCategory)}
                          className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                        >
                          {CATEGORY_CATALOG.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[12px] text-on-surface-variant">Thư mục</span>
                        <select
                          value={editFolder}
                          onChange={(e) => setEditFolder(e.target.value as MediaFolder)}
                          className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface font-mono text-[12px] focus:outline-none focus:border-primary"
                        >
                          {allFolders.map((f) => (
                            <option key={f.id} value={f.path}>
                              {f.path}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="block">
                      <span className="text-[12px] text-on-surface-variant">
                        Nhãn (phẩy phân cách)
                      </span>
                      <input
                        value={editTags}
                        onChange={(e) => setEditTags(e.target.value)}
                        className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                      />
                    </label>

                    <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
                      <button
                        type="button"
                        onClick={() => {
                          deleteMediaAsset(activeAsset.id);
                          setActiveAssetId(null);
                        }}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-error/40 text-error text-[12px] font-semibold hover:bg-error/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Xóa tệp Media
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          updateMediaAsset(activeAsset.id, {
                            category: editCategory,
                            categoryLabel:
                              activeMeta.isVideo && editCategory === 'actual'
                                ? 'Video thực tế'
                                : CATEGORY_LABELS[editCategory],
                            folder: editFolder,
                            tags: editTags
                              .split(',')
                              .map((t) => t.trim())
                              .filter(Boolean),
                          });
                        }}
                        className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Lưu phân loại
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function MediaPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-surface border border-outline-variant rounded-md p-8 text-center text-[13px] text-on-surface-variant">
          Đang tải Kho lưu trữ Media...
        </div>
      }
    >
      <MediaLibraryContent />
    </Suspense>
  );
}
