'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, m } from 'motion/react';
import {
  Search,
  LayoutGrid,
  List,
  Download,
  FolderPlus,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Trash2,
  FolderTree,
  Lightbulb,
  Armchair,
  Sparkles,
  Leaf,
  Edit3,
  X,
  Layers,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { downloadTextFile, formatCurrency, getStatusLabel, toCsv } from '@/lib/format';
import { FallbackImage } from '@/components/FallbackImage';
import { PhotoReviewStatusText, ProductStatusBadge } from '@/components/StatusBadge';
import type { CategoryNode, ProductStatus, VerificationStatus } from '@/lib/types';

type TreeSelection =
  | { type: 'all' }
  | { type: 'category'; categoryId: string }
  | { type: 'sub'; categoryId: string; subId: string };

type CategoryModalState =
  | null
  | { mode: 'add-root' }
  | { mode: 'add-sub'; parentId: string; parentName: string }
  | { mode: 'edit-root'; categoryId: string; currentName: string }
  | { mode: 'edit-sub'; parentId: string; parentName: string; subId: string; currentName: string };

type DeleteConfirmState =
  | null
  | { type: 'root'; categoryId: string; name: string; childCount: number }
  | { type: 'sub'; parentId: string; subId: string; name: string };

function getCategoryIcon(icon: CategoryNode['icon']) {
  if (icon === 'lightbulb') return Lightbulb;
  if (icon === 'chair') return Armchair;
  if (icon === 'leaf') return Leaf;
  return Sparkles;
}

export default function ProductCatalogPage() {
  const products = useHubSelector((s) => s.products);
  const variants = useHubSelector((s) => s.variants);
  const categories = useHubSelector((s) => s.categories);
  const projects = useHubSelector((s) => s.projects);
  const currency = useHubSelector((s) => s.settings.currency);
  const {
    setAddProductModalOpen,
    addProductsToProject,
    deleteProduct,
    addCategory,
    updateCategory,
    deleteCategory,
    updateSubCategory,
    deleteSubCategory,
    recordSyncJob,
    pushToast,
  } = useHubActions();

  const [viewMode, setViewMode] = useState<'gallery' | 'table'>('gallery');
  const [selection, setSelection] = useState<TreeSelection>({ type: 'all' });
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProductStatus>('ALL');
  const [verificationFilter, setVerificationFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [sortBy, setSortBy] = useState<'updated' | 'price_asc' | 'price_desc' | 'completeness'>('updated');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetProjectId, setTargetProjectId] = useState(projects[0]?.id || '');
  const [page, setPage] = useState(1);
  const pageSize = 9;

  // Category Tree CRUD Modals & Mobile/Tablet collapsible tree
  const [mobileTreeOpen, setMobileTreeOpen] = useState(false);
  const [catModal, setCatModal] = useState<CategoryModalState>(null);
  const [catInputName, setCatInputName] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState>(null);

  // Resolve active category / sub-category safely (in case a node was renamed or deleted)
  const activeCategory = useMemo(() => {
    if (selection.type === 'all') return null;
    return categories.find((c) => c.id === selection.categoryId) || null;
  }, [categories, selection]);

  const activeSubCategory = useMemo(() => {
    if (selection.type !== 'sub' || !activeCategory) return null;
    return activeCategory.children.find((ch) => ch.id === selection.subId) || null;
  }, [activeCategory, selection]);

  // Live product counts per root category and sub-category
  const categoryCountMap = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      map.set(p.category, (map.get(p.category) || 0) + 1);
    });
    return map;
  }, [products]);

  const subCategoryCountMap = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      if (p.subCategory) {
        const key = `${p.category}::${p.subCategory}`;
        map.set(key, (map.get(key) || 0) + 1);
      }
    });
    return map;
  }, [products]);

  const variantsByProductMap = useMemo(() => {
    const map = new Map<string, typeof variants>();
    variants.forEach((v) => {
      const existing = map.get(v.productId);
      if (existing) existing.push(v);
      else map.set(v.productId, [v]);
    });
    return map;
  }, [variants]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (activeCategory) {
        if (p.category !== activeCategory.name) return false;
        if (activeSubCategory && p.subCategory !== activeSubCategory.name) return false;
      }
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (verificationFilter !== 'ALL' && p.verificationStatus !== verificationFilter) return false;
      if (q) {
        const prodVariants = variantsByProductMap.get(p.id) || [];
        const matchesVariant = prodVariants.some(
          (v) =>
            (v.size || '').toLowerCase().includes(q) ||
            (v.dimensions || '').toLowerCase().includes(q) ||
            (v.material || '').toLowerCase().includes(q) ||
            v.attributes.some((a) => a.toLowerCase().includes(q))
        );
        if (
          !p.name.toLowerCase().includes(q) &&
          !p.sku.toLowerCase().includes(q) &&
          !p.material.toLowerCase().includes(q) &&
          !p.category.toLowerCase().includes(q) &&
          !(p.subCategory || '').toLowerCase().includes(q) &&
          !matchesVariant
        ) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.retailPrice - b.retailPrice);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.retailPrice - a.retailPrice);
    if (sortBy === 'completeness') return [...list].sort((a, b) => b.completeness - a.completeness);
    return list;
  }, [
    products,
    variantsByProductMap,
    activeCategory,
    activeSubCategory,
    deferredQuery,
    statusFilter,
    verificationFilter,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize]
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allPageSelected =
    pageItems.length > 0 && pageItems.every((p) => selectedIdSet.has(p.id));

  const toggleAllPage = () => {
    const pageIdSet = new Set(pageItems.map((p) => p.id));
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIdSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageItems.map((p) => p.id)])));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openCatModal = (next: CategoryModalState) => {
    if (!next) {
      setCatModal(null);
      return;
    }
    if (next.mode === 'edit-root' || next.mode === 'edit-sub') {
      setCatInputName(next.currentName);
    } else {
      setCatInputName('');
    }
    setCatModal(next);
  };

  const handleSaveCategoryModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catInputName.trim();
    if (!trimmed || !catModal) return;

    if (catModal.mode === 'add-root') {
      addCategory({ name: trimmed });
    } else if (catModal.mode === 'add-sub') {
      addCategory({ name: trimmed, parentId: catModal.parentId });
      setCollapsedIds((prev) => ({ ...prev, [catModal.parentId]: false }));
    } else if (catModal.mode === 'edit-root') {
      updateCategory(catModal.categoryId, { name: trimmed });
    } else if (catModal.mode === 'edit-sub') {
      updateSubCategory(catModal.parentId, catModal.subId, trimmed);
    }
    setCatModal(null);
    setCatInputName('');
  };

  const handleConfirmDelete = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.type === 'root') {
      deleteCategory(deleteConfirm.categoryId);
      if (selection.type !== 'all' && selection.categoryId === deleteConfirm.categoryId) {
        setSelection({ type: 'all' });
      }
    } else {
      deleteSubCategory(deleteConfirm.parentId, deleteConfirm.subId);
      if (selection.type === 'sub' && selection.subId === deleteConfirm.subId) {
        setSelection({ type: 'category', categoryId: deleteConfirm.parentId });
      }
    }
    setDeleteConfirm(null);
  };

  const handleExportCsv = (ids?: string[]) => {
    const source = ids && ids.length > 0 ? products.filter((p) => ids.includes(p.id)) : filtered;
    const headers = [
      'Tên sản phẩm',
      'Danh mục',
      'Danh mục con',
      'Chất liệu',
      'Kích thước',
      'Giá sỉ',
      'Giá bán lẻ',
      'Trạng thái',
      'Độ hoàn thiện (%)',
      'Có 3D',
    ];
    const rows = source.map((p) => [
      p.name,
      p.category,
      p.subCategory || '',
      p.material,
      p.dimensions,
      p.wholesalePrice,
      p.retailPrice,
      getStatusLabel(p.status),
      p.completeness,
      p.has3D ? 'Có' : 'Chưa',
    ]);
    const csv = '\uFEFF' + toCsv(headers, rows);
    const filename = `va-product-catalog-${source.length}-sp.csv`;
    downloadTextFile(filename, csv, 'text/csv;charset=utf-8;');
    recordSyncJob({
      filename,
      type: 'Xuất danh mục',
      recordCountLabel: `${source.length} sản phẩm`,
      actor: 'Minh Anh',
      status: 'success',
      statusLabel: 'Hoàn tất',
      format: 'CSV',
    });
    pushToast(`Đã xuất ${source.length} sản phẩm ra tệp ${filename}`);
  };

  return (
    <div className="space-y-5 page-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display font-bold text-[20px] sm:text-[24px] text-on-surface tracking-tight">
            Danh mục sản phẩm
          </h1>
          <p className="text-[12px] sm:text-[13px] text-on-surface-variant mt-0.5">
            Quản trị cây danh mục đa cấp và duyệt toàn bộ sản phẩm trực quan theo dạng Gallery hoặc Bảng.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExportCsv()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium text-on-surface hover:bg-surface-container transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Xuất CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setAddProductModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm sản phẩm</span>
          </button>
        </div>
      </div>

      {/* Unified Split-Pane Layout: Left Editable Category Tree + Right Product Gallery/Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Editable Category Tree (collapsible on mobile & tablet portrait) */}
        <aside className="lg:col-span-3 bg-surface border border-outline-variant rounded-md overflow-hidden lg:sticky lg:top-20">
          <div className="px-3.5 py-2.5 sm:py-3 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileTreeOpen((o) => !o)}
              aria-expanded={mobileTreeOpen}
              className="flex items-center gap-2 min-w-0 flex-1 text-left lg:pointer-events-none"
            >
              <FolderTree className="w-4 h-4 text-primary shrink-0" />
              <div className="min-w-0 flex-1">
                <h2 className="font-display font-bold text-[14px] text-on-surface truncate">
                  Cây danh mục
                </h2>
                <span className="lg:hidden block text-[11px] text-on-surface-variant truncate">
                  {activeSubCategory
                    ? `${activeCategory?.name} › ${activeSubCategory.name}`
                    : activeCategory
                    ? activeCategory.name
                    : `Tất cả (${products.length})`}
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-on-surface-variant shrink-0 transition-transform lg:hidden ${
                  mobileTreeOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => openCatModal({ mode: 'add-root' })}
              className="inline-flex items-center gap-1 h-7 px-2 rounded bg-primary text-on-primary text-[11px] font-semibold hover:bg-secondary transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tạo mới
            </button>
          </div>

          <div
            className={`${
              mobileTreeOpen ? 'block' : 'hidden lg:block'
            } p-2 space-y-1 max-h-[55dvh] lg:max-h-[calc(100dvh-12rem)] overflow-y-auto overscroll-contain`}
          >
            {/* Root Node: All Products */}
            <button
              type="button"
              onClick={() => {
                setSelection({ type: 'all' });
                setPage(1);
                setMobileTreeOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors ${
                selection.type === 'all'
                  ? 'bg-primary-container text-primary font-semibold'
                  : 'text-on-surface hover:bg-surface-container-low'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0 text-[13px]">
                <Layers className="w-4 h-4 shrink-0" />
                <span className="truncate">Tất cả sản phẩm</span>
              </span>
              <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-surface border border-outline-variant text-on-surface-variant">
                {products.length}
              </span>
            </button>

            <div className="border-t border-outline-variant/70 my-1.5" />

            {/* Category Tree Nodes */}
            {categories.length === 0 ? (
              <div className="px-3 py-6 text-center text-[12px] text-on-surface-variant">
                Chưa có danh mục nào. Bấm &ldquo;Tạo mới&rdquo; để bắt đầu.
              </div>
            ) : (
              categories.map((cat) => {
                const Icon = getCategoryIcon(cat.icon);
                const isCollapsed = Boolean(collapsedIds[cat.id]);
                const isRootActive =
                  selection.type === 'category' && selection.categoryId === cat.id;
                const liveCount = categoryCountMap.get(cat.name) || 0;

                return (
                  <div key={cat.id} className="space-y-0.5">
                    <div
                      className={`group flex items-center gap-1 rounded-md px-1.5 py-1.5 transition-colors ${
                        isRootActive
                          ? 'bg-primary-container text-primary'
                          : 'text-on-surface hover:bg-surface-container-low'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleCollapse(cat.id)}
                        aria-label={isCollapsed ? 'Mở rộng danh mục' : 'Thu gọn danh mục'}
                        className="w-5 h-5 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container shrink-0"
                      >
                        {cat.children.length > 0 ? (
                          isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-outline-variant" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelection({ type: 'category', categoryId: cat.id });
                          setPage(1);
                          setMobileTreeOpen(false);
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left py-0.5"
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span
                          className={`text-[13px] truncate ${
                            isRootActive ? 'font-semibold' : 'font-medium'
                          }`}
                        >
                          {cat.name}
                        </span>
                      </button>

                      {/* Inline CRUD actions (visible on hover / focus / active) */}
                      <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openCatModal({
                              mode: 'add-sub',
                              parentId: cat.id,
                              parentName: cat.name,
                            })
                          }
                          title="Thêm danh mục con"
                          aria-label={`Thêm danh mục con vào ${cat.name}`}
                          className="w-6 h-6 rounded flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openCatModal({
                              mode: 'edit-root',
                              categoryId: cat.id,
                              currentName: cat.name,
                            })
                          }
                          title="Đổi tên danh mục"
                          aria-label={`Đổi tên ${cat.name}`}
                          className="w-6 h-6 rounded flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              type: 'root',
                              categoryId: cat.id,
                              name: cat.name,
                              childCount: cat.children.length,
                            })
                          }
                          title="Xóa danh mục"
                          aria-label={`Xóa ${cat.name}`}
                          className="w-6 h-6 rounded flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-surface"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-surface border border-outline-variant text-on-surface-variant shrink-0">
                        {liveCount}
                      </span>
                    </div>

                    {/* Sub-categories Tree Branch */}
                    {!isCollapsed && cat.children.length > 0 && (
                      <div className="ml-4 pl-2.5 border-l border-outline-variant/80 space-y-0.5 py-0.5">
                        {cat.children.map((ch) => {
                          const isSubActive =
                            selection.type === 'sub' &&
                            selection.categoryId === cat.id &&
                            selection.subId === ch.id;
                          const subCount =
                            subCategoryCountMap.get(`${cat.name}::${ch.name}`) || 0;

                          return (
                            <div
                              key={ch.id}
                              className={`group flex items-center gap-1 rounded px-2 py-1 transition-colors ${
                                isSubActive
                                  ? 'bg-primary-container text-primary font-semibold'
                                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelection({
                                    type: 'sub',
                                    categoryId: cat.id,
                                    subId: ch.id,
                                  });
                                  setPage(1);
                                  setMobileTreeOpen(false);
                                }}
                                className="flex-1 min-w-0 text-left text-[12px] truncate py-0.5"
                              >
                                {ch.name}
                              </button>

                              <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCatModal({
                                      mode: 'edit-sub',
                                      parentId: cat.id,
                                      parentName: cat.name,
                                      subId: ch.id,
                                      currentName: ch.name,
                                    })
                                  }
                                  title="Sửa danh mục con"
                                  aria-label={`Sửa ${ch.name}`}
                                  className="w-5 h-5 rounded flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteConfirm({
                                      type: 'sub',
                                      parentId: cat.id,
                                      subId: ch.id,
                                      name: ch.name,
                                    })
                                  }
                                  title="Xóa danh mục con"
                                  aria-label={`Xóa ${ch.name}`}
                                  className="w-5 h-5 rounded flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-surface"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>

                              <span className="text-[10px] font-mono tabular-nums text-on-surface-variant shrink-0">
                                {subCount}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: Product Gallery & Table */}
        <div className="lg:col-span-9 space-y-4 min-w-0">
          {/* Active Category Scope Breadcrumb Bar */}
          {activeCategory && (
            <div className="bg-surface border border-outline-variant rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                <button
                  type="button"
                  onClick={() => {
                    setSelection({ type: 'all' });
                    setPage(1);
                  }}
                  className="text-on-surface-variant hover:text-primary transition-colors"
                >
                  Tất cả sản phẩm
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-on-surface-variant" />
                <button
                  type="button"
                  onClick={() => {
                    setSelection({ type: 'category', categoryId: activeCategory.id });
                    setPage(1);
                  }}
                  className={
                    activeSubCategory
                      ? 'text-on-surface-variant hover:text-primary transition-colors'
                      : 'font-semibold text-on-surface'
                  }
                >
                  {activeCategory.name}
                </button>
                {activeSubCategory && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 text-on-surface-variant" />
                    <span className="font-semibold text-primary">{activeSubCategory.name}</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    openCatModal({
                      mode: 'add-sub',
                      parentId: activeCategory.id,
                      parentName: activeCategory.name,
                    })
                  }
                  className="h-7 px-2.5 rounded border border-outline bg-surface text-[12px] font-medium text-on-surface hover:bg-surface-container inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Danh mục con
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelection({ type: 'all' });
                    setPage(1);
                  }}
                  className="h-7 px-2.5 rounded text-[12px] font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                >
                  Xem tất cả
                </button>
              </div>
            </div>
          )}

          {/* Filter & View Toolbar */}
          <div className="bg-surface border border-outline-variant rounded-md p-3 flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm theo tên sản phẩm, chất liệu, danh mục..."
                className="w-full h-9 pl-9 pr-3 rounded-md border border-outline-variant bg-surface-container-low text-[13px] focus:outline-none focus:bg-surface focus:border-primary"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'ALL' | ProductStatus);
                  setPage(1);
                }}
                className="h-9 px-2.5 sm:px-3 rounded-md border border-outline-variant bg-surface text-[12px] sm:text-[13px] flex-1 sm:flex-none min-w-[130px] focus:outline-none focus:border-primary"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="ready">Sẵn sàng kinh doanh</option>
                <option value="missing_actual">Thiếu hình ảnh thực tế</option>
                <option value="missing_info">Thiếu thông tin sản phẩm</option>
              </select>

              <select
                value={verificationFilter}
                onChange={(e) => {
                  setVerificationFilter(e.target.value as 'ALL' | VerificationStatus);
                  setPage(1);
                }}
                aria-label="Lọc theo trạng thái duyệt ảnh"
                className="h-9 px-2.5 sm:px-3 rounded-md border border-outline-variant bg-surface text-[12px] sm:text-[13px] flex-1 sm:flex-none min-w-[130px] focus:outline-none focus:border-primary"
              >
                <option value="ALL">Tất cả duyệt ảnh</option>
                <option value="approved">Đã duyệt ảnh</option>
                <option value="pending">Chờ duyệt ảnh</option>
                <option value="revision">Ảnh bị từ chối</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="h-9 px-2.5 sm:px-3 rounded-md border border-outline-variant bg-surface text-[12px] sm:text-[13px] flex-1 sm:flex-none min-w-[130px] focus:outline-none focus:border-primary"
              >
                <option value="updated">Mới cập nhật</option>
                <option value="completeness">Hoàn thiện cao nhất</option>
                <option value="price_asc">Giá tăng dần</option>
                <option value="price_desc">Giá giảm dần</option>
              </select>

              <div className="flex rounded-md border border-outline-variant overflow-hidden bg-surface-container-low p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('gallery')}
                  aria-label="Xem dạng Gallery"
                  title="Xem dạng Gallery"
                  className={`h-8 px-2.5 rounded flex items-center gap-1.5 text-[12px] font-medium transition-colors ${
                    viewMode === 'gallery'
                      ? 'bg-surface text-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Gallery</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  aria-label="Xem dạng Bảng"
                  title="Xem dạng Bảng"
                  className={`h-8 px-2.5 rounded flex items-center gap-1.5 text-[12px] font-medium transition-colors ${
                    viewMode === 'table'
                      ? 'bg-surface text-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Bảng</span>
                </button>
              </div>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div className="bg-primary-container border border-primary/30 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] font-semibold text-primary">
                Đã chọn {selectedIds.length} sản phẩm
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={targetProjectId}
                  onChange={(e) => setTargetProjectId(e.target.value)}
                  className="h-8 px-2.5 rounded border border-outline bg-surface text-[12px]"
                >
                  {projects.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (targetProjectId) {
                      addProductsToProject(targetProjectId, selectedIds);
                      setSelectedIds([]);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Thêm vào dự án BOQ
                </button>
                <button
                  type="button"
                  onClick={() => handleExportCsv(selectedIds)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-outline bg-surface text-[12px] font-medium hover:bg-surface-container"
                >
                  <Download className="w-3.5 h-3.5" />
                  Xuất mục đã chọn
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="h-8 px-2.5 text-[12px] text-on-surface-variant hover:text-on-surface"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>
          )}

          {/* Product Display: Gallery (Default) or Table */}
          {pageItems.length === 0 ? (
            <div className="bg-surface border border-outline-variant rounded-md px-6 py-14 text-center space-y-3">
              <p className="text-[14px] font-medium text-on-surface">
                Chưa có sản phẩm nào trong mục này.
              </p>
              <p className="text-[12px] text-on-surface-variant">
                Thử chuyển sang danh mục khác, xóa bộ lọc tìm kiếm hoặc thêm sản phẩm mới.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                {(activeCategory || query || statusFilter !== 'ALL' || verificationFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelection({ type: 'all' });
                      setQuery('');
                      setStatusFilter('ALL');
                      setVerificationFilter('ALL');
                    }}
                    className="h-8 px-3.5 rounded-md border border-outline bg-surface text-[12px] font-medium text-on-surface hover:bg-surface-container"
                  >
                    Xem toàn bộ sản phẩm
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAddProductModalOpen(true)}
                  className="h-8 px-3.5 rounded-md bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm sản phẩm
                </button>
              </div>
            </div>
          ) : viewMode === 'gallery' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {pageItems.map((p) => {
                const selected = selectedIdSet.has(p.id);
                const prodVariants = variantsByProductMap.get(p.id) || [];
                return (
                  <div
                    key={p.id}
                    className={`cv-auto-card group bg-surface border rounded-md overflow-hidden flex flex-col transition-colors ${
                      selected
                        ? 'border-primary ring-1 ring-primary/30'
                        : 'border-outline-variant hover:border-outline'
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-surface-container overflow-hidden">
                      <Link href={`/products/${p.id}`} className="block w-full h-full">
                        <FallbackImage
                          src={p.image}
                          alt={p.name}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      </Link>
                      <label className="absolute top-2.5 left-2.5 w-6 h-6 rounded bg-surface/90 border border-outline flex items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleOne(p.id)}
                          aria-label={`Chọn ${p.name}`}
                          className="w-3.5 h-3.5 accent-primary"
                        />
                      </label>
                      {prodVariants.length > 0 && (
                        <Link
                          href={`/products/${p.id}#variants`}
                          className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sidebar/85 text-white text-[10px] font-semibold hover:bg-primary transition-colors"
                        >
                          <Layers className="w-3 h-3" />
                          <span className="font-mono tabular-nums">{prodVariants.length}</span> phiên bản
                        </Link>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col">
                      <div className="text-[11px] text-on-surface-variant truncate">
                        {p.category}
                        {p.subCategory ? ` • ${p.subCategory}` : ''}
                      </div>
                      <Link
                        href={`/products/${p.id}`}
                        className="font-semibold text-[14px] text-on-surface hover:text-primary mt-0.5 line-clamp-2 leading-snug"
                      >
                        {p.name}
                      </Link>
                      <div className="text-[12px] text-on-surface-variant mt-1 truncate">
                        {p.material} • <span className="font-mono">{p.dimensions}</span>
                      </div>
                      {prodVariants.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {prodVariants.slice(0, 3).map((v) => (
                            <span
                              key={v.id}
                              className="px-1.5 py-0.5 rounded bg-surface-container text-[10px] font-medium text-on-surface-variant border border-outline-variant/80 truncate max-w-[110px]"
                            >
                              {v.size || v.attributes[0]}
                            </span>
                          ))}
                          {prodVariants.length > 3 && (
                            <span className="px-1.5 py-0.5 rounded bg-surface-container text-[10px] font-mono text-on-surface-variant">
                              +{prodVariants.length - 3}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-auto pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[15px] text-primary tabular-nums">
                          {formatCurrency(p.retailPrice, currency)}
                        </span>
                        <span className="text-[11px] font-mono text-on-surface-variant tabular-nums">
                          {p.completeness}% đủ
                        </span>
                      </div>

                      <div className="mt-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <ProductStatusBadge status={p.status} />
                          <div className="flex items-center gap-1">
                            <Link
                              href={`/products/${p.id}`}
                              className="text-[12px] font-semibold text-primary hover:underline px-1.5 py-0.5"
                            >
                              Chi tiết
                            </Link>
                            <button
                              type="button"
                              onClick={() => deleteProduct(p.id)}
                              aria-label={`Xóa ${p.name}`}
                              className="p-1 text-on-surface-variant hover:text-error rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/60">
                          <PhotoReviewStatusText
                            status={p.verificationStatus}
                            note={p.verificationNote}
                            compact
                          />
                          {p.verifiedBy && (
                            <span className="text-[10px] text-on-surface-variant truncate">
                              {p.verifiedBy}
                            </span>
                          )}
                        </div>
                        {p.verificationStatus === 'revision' && p.verificationNote && (
                          <p
                            title={p.verificationNote}
                            className="text-[11px] text-error line-clamp-1 leading-snug"
                          >
                            Lý do: {p.verificationNote}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={toggleAllPage}
                          aria-label="Chọn tất cả"
                          className="w-4 h-4 rounded border-outline accent-primary"
                        />
                      </th>
                      <th className="px-3 py-3">Sản phẩm</th>
                      <th className="px-3 py-3">Danh mục</th>
                      <th className="px-3 py-3">Chất liệu / Kích thước</th>
                      <th className="px-3 py-3 text-right">Giá sỉ</th>
                      <th className="px-3 py-3 text-right">Giá bán lẻ</th>
                      <th className="px-3 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant text-[13px]">
                    {pageItems.map((p) => (
                      <tr
                        key={p.id}
                        className="cv-auto-row hover:bg-surface-container-low/70 transition-colors"
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIdSet.has(p.id)}
                            onChange={() => toggleOne(p.id)}
                            aria-label={`Chọn ${p.name}`}
                            className="w-4 h-4 rounded border-outline accent-primary"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <Link href={`/products/${p.id}`} className="flex items-center gap-3 group">
                            <div className="w-11 h-11 rounded overflow-hidden border border-outline-variant shrink-0 bg-surface-container">
                              <FallbackImage
                                src={p.image}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-on-surface group-hover:text-primary transition-colors truncate max-w-[230px]">
                                {p.name}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-on-surface-variant mt-0.5">
                                {(variantsByProductMap.get(p.id)?.length || 0) > 0 && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 rounded bg-primary-container text-primary font-semibold">
                                    <Layers className="w-3 h-3" />{' '}
                                    {variantsByProductMap.get(p.id)?.length} phiên bản
                                  </span>
                                )}
                                <span className="font-mono tabular-nums">{p.completeness}% đủ</span>
                              </div>
                            </div>
                          </Link>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="text-on-surface">{p.category}</div>
                          {p.subCategory && (
                            <div className="text-[11px] text-on-surface-variant">{p.subCategory}</div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="text-on-surface truncate max-w-[160px]">{p.material}</div>
                          <div className="text-[11px] font-mono text-on-surface-variant">
                            {p.dimensions}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(p.wholesalePrice, currency)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          {formatCurrency(p.retailPrice, currency)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="space-y-1">
                            <ProductStatusBadge status={p.status} />
                            <div>
                              <PhotoReviewStatusText
                                status={p.verificationStatus}
                                note={p.verificationNote}
                                compact
                              />
                            </div>
                            {p.verificationStatus === 'revision' && p.verificationNote && (
                              <div
                                title={p.verificationNote}
                                className="text-[11px] text-error truncate max-w-[200px]"
                              >
                                {p.verificationNote}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <Link
                              href={`/products/${p.id}`}
                              className="text-[12px] font-semibold text-primary hover:underline"
                            >
                              Chi tiết
                            </Link>
                            <button
                              type="button"
                              onClick={() => deleteProduct(p.id)}
                              aria-label={`Xóa ${p.name}`}
                              className="p-1 text-on-surface-variant hover:text-error rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] sm:text-[13px] text-on-surface-variant pt-1">
            <span className="tabular-nums">
              Hiển thị {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, filtered.length)} trên tổng {filtered.length} sản phẩm
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 px-2.5 rounded border border-outline-variant bg-surface disabled:opacity-40 hover:bg-surface-container flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Trước
              </button>
              <span className="px-3 font-mono text-[12px] tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 px-2.5 rounded border border-outline-variant bg-surface disabled:opacity-40 hover:bg-surface-container flex items-center gap-1"
              >
                Sau
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Category & Sub-Category Modal */}
      <AnimatePresence>
        {catModal && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setCatModal(null)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
          >
            <m.form
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveCategoryModal}
              className="w-full max-w-md bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
                <div>
                  <h3 className="font-display font-bold text-[16px] text-on-surface">
                    {catModal.mode === 'add-root'
                      ? 'Tạo danh mục mới'
                      : catModal.mode === 'add-sub'
                      ? 'Thêm danh mục con'
                      : catModal.mode === 'edit-root'
                      ? 'Đổi tên danh mục'
                      : 'Đổi tên danh mục con'}
                  </h3>
                  {(catModal.mode === 'add-sub' || catModal.mode === 'edit-sub') && (
                    <p className="text-[11px] text-on-surface-variant">
                      Thuộc danh mục: <strong className="text-on-surface">{catModal.parentName}</strong>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCatModal(null)}
                  aria-label="Đóng"
                  className="p-1 rounded hover:bg-surface-container"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5">
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    {catModal.mode === 'add-sub' || catModal.mode === 'edit-sub'
                      ? 'Tên danh mục con *'
                      : 'Tên danh mục *'}
                  </span>
                  <input
                    required
                    autoFocus
                    value={catInputName}
                    onChange={(e) => setCatInputName(e.target.value)}
                    placeholder={
                      catModal.mode === 'add-sub' || catModal.mode === 'edit-sub'
                        ? 'VD: Đèn tường ngoài trời'
                        : 'VD: Tranh & Decor treo tường'
                    }
                    className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </label>
              </div>
              <div className="px-5 py-3 border-t border-outline-variant flex justify-end gap-2 bg-surface-container-low">
                <button
                  type="button"
                  onClick={() => setCatModal(null)}
                  className="h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
                >
                  Lưu thay đổi
                </button>
              </div>
            </m.form>
          </m.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirm && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setDeleteConfirm(null)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
          >
            <m.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-display font-bold text-[15px] text-on-surface">
                  Xác nhận xóa danh mục
                </h3>
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  aria-label="Đóng"
                  className="p-1 rounded hover:bg-surface-container"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 text-[13px] text-on-surface-variant space-y-2">
                <p>
                  Bạn có chắc muốn xóa{' '}
                  {deleteConfirm.type === 'root' ? 'danh mục' : 'danh mục con'}{' '}
                  <strong className="text-on-surface">&ldquo;{deleteConfirm.name}&rdquo;</strong>?
                </p>
                {deleteConfirm.type === 'root' && deleteConfirm.childCount > 0 && (
                  <p className="text-[12px] text-error">
                    Thao tác này cũng sẽ gỡ {deleteConfirm.childCount} danh mục con bên trong (các sản phẩm hiện có vẫn được giữ nguyên).
                  </p>
                )}
              </div>
              <div className="px-5 py-3 border-t border-outline-variant bg-surface-container-low flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  className="h-8 px-3 rounded-md border border-outline bg-surface text-[12px] font-medium"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="h-8 px-3.5 rounded-md bg-error text-white text-[12px] font-semibold hover:opacity-90"
                >
                  Xóa ngay
                </button>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
