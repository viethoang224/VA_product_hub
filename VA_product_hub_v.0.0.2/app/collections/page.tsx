'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { Plus, Printer, X, BookOpen } from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { IMAGES } from '@/lib/seed-data';
import { FallbackImage } from '@/components/FallbackImage';
import type { CollectionItem, CollectionStatus } from '@/lib/types';

export default function CollectionsPage() {
  const collections = useHubSelector((s) => s.collections);
  const { addCollection } = useHubActions();
  const [statusTab, setStatusTab] = useState<'all' | CollectionStatus>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [previewCollection, setPreviewCollection] = useState<CollectionItem | null>(null);

  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [colStatus, setColStatus] = useState<CollectionStatus>('active');

  const statusCounts = useMemo(() => {
    let active = 0;
    let upcoming = 0;
    let project = 0;
    for (let i = 0; i < collections.length; i += 1) {
      const s = collections[i].status;
      if (s === 'active') active += 1;
      else if (s === 'upcoming') upcoming += 1;
      else project += 1;
    }
    return { active, upcoming, project };
  }, [collections]);

  const filtered = useMemo(
    () =>
      statusTab === 'all'
        ? collections
        : collections.filter((c) => c.status === statusTab),
    [collections, statusTab]
  );

  const getStatusLabel = (s: CollectionStatus) =>
    s === 'active' ? 'Đang kinh doanh' : s === 'upcoming' ? 'Sắp ra mắt' : 'Dự án riêng';

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addCollection({
      name: name.trim(),
      description: desc.trim() || 'Bộ sưu tập sản phẩm decor mới chọn lọc.',
      status: colStatus,
      images: [IMAGES.rattanLamp, IMAGES.ceramicVase],
    });
    setName('');
    setDesc('');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-5 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-[20px] sm:text-[24px] text-on-surface tracking-tight">
            Bộ sưu tập &amp; Lookbook
          </h1>
          <p className="text-[13px] text-on-surface-variant mt-0.5">
            Nhóm sản phẩm theo phong cách thiết kế, mùa vụ hoặc dự án biệt thự / khách sạn để xuất Lookbook.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
        >
          <Plus className="w-4 h-4" />
          Tạo bộ sưu tập
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant pb-3">
        {[
          { key: 'all', label: `Tất cả (${collections.length})` },
          {
            key: 'active',
            label: `Đang kinh doanh (${statusCounts.active})`,
          },
          {
            key: 'upcoming',
            label: `Sắp ra mắt (${statusCounts.upcoming})`,
          },
          {
            key: 'project',
            label: `Dự án riêng (${statusCounts.project})`,
          },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusTab(tab.key as typeof statusTab)}
            className={`h-8 px-3.5 rounded-md text-[13px] font-medium transition-colors ${
              statusTab === tab.key
                ? 'bg-primary text-on-primary'
                : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 2-Col Collection Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {filtered.map((col) => (
          <div
            key={col.id}
            className="bg-surface border border-outline-variant rounded-md overflow-hidden flex flex-col hover:border-outline transition-colors"
          >
            <div className="grid grid-cols-2 gap-0.5 bg-outline-variant h-52">
              <FallbackImage src={col.images[0]} alt={col.name} className="w-full h-full object-cover" />
              <FallbackImage src={col.images[1]} alt={col.name} className="w-full h-full object-cover" />
            </div>
            <div className="p-5 flex-1 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display font-bold text-[18px] text-on-surface leading-snug">
                  {col.name}
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                    col.status === 'active'
                      ? 'bg-emerald-700 text-white'
                      : col.status === 'upcoming'
                      ? 'bg-amber-700 text-white'
                      : 'bg-primary text-white'
                  }`}
                >
                  {getStatusLabel(col.status)}
                </span>
              </div>
              <p className="text-[13px] text-on-surface-variant mt-1.5 flex-1">
                {col.description}
              </p>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-on-surface-variant">
                    Tiến độ sẵn sàng ({col.productCount} SKU)
                  </span>
                  <span className="font-mono font-semibold text-on-surface tabular-nums">
                    {col.readyPercent}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${col.readyPercent}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-outline-variant flex justify-end">
                <button
                  type="button"
                  onClick={() => setPreviewCollection(col)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-outline bg-surface text-[12px] font-semibold text-on-surface hover:bg-surface-container"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Xem Lookbook &amp; In
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create Modal */}
      <AnimatePresence>
        {createOpen && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCreateOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
          >
            <m.form
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreate}
              className="w-full max-w-md bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-display font-bold text-[16px]">Tạo bộ sưu tập mới</h3>
                <button type="button" onClick={() => setCreateOpen(false)} className="p-1 rounded hover:bg-surface-container">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3.5">
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Tên bộ sưu tập *
                  </span>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Indochine Heritage 2027"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
                  />
                </label>
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Mô tả ngắn
                  </span>
                  <textarea
                    rows={3}
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    className="mt-1 w-full p-3 rounded-md border border-outline bg-surface text-[13px]"
                  />
                </label>
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Trạng thái
                  </span>
                  <select
                    value={colStatus}
                    onChange={(e) => setColStatus(e.target.value as CollectionStatus)}
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
                  >
                    <option value="active">Đang kinh doanh</option>
                    <option value="upcoming">Sắp ra mắt</option>
                    <option value="project">Dự án riêng</option>
                  </select>
                </label>
              </div>
              <div className="px-5 py-3 border-t border-outline-variant bg-surface-container-low flex justify-end gap-2">
                <button type="button" onClick={() => setCreateOpen(false)} className="h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px]">
                  Hủy
                </button>
                <button type="submit" className="h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary">
                  Tạo bộ sưu tập
                </button>
              </div>
            </m.form>
          </m.div>
        )}
      </AnimatePresence>

      {/* Lookbook Preview Modal */}
      <AnimatePresence>
        {previewCollection && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewCollection(null)}
            className="fixed inset-0 z-50 bg-sidebar/60 flex items-center justify-center p-2.5 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <m.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[92dvh] flex flex-col bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between bg-surface-container-low print:hidden">
                <h3 className="font-display font-bold text-[16px]">
                  Lookbook Preview — {previewCollection.name}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-primary text-on-primary text-[12px] font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    In / Xuất PDF
                  </button>
                  <button type="button" onClick={() => setPreviewCollection(null)} className="p-1.5 rounded hover:bg-surface-container">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-4">
                <div className="grid grid-cols-2 gap-2 sm:gap-3 h-44 sm:h-64">
                  <FallbackImage
                    src={previewCollection.images[0]}
                    alt={previewCollection.name}
                    className="w-full h-full object-cover rounded-md border border-outline-variant"
                  />
                  <FallbackImage
                    src={previewCollection.images[1]}
                    alt={previewCollection.name}
                    className="w-full h-full object-cover rounded-md border border-outline-variant"
                  />
                </div>
                <div>
                  <div className="font-mono text-[11px] uppercase text-primary font-semibold">
                    VA Product Hub Lookbook • {getStatusLabel(previewCollection.status)}
                  </div>
                  <h4 className="font-display font-bold text-[24px] text-on-surface mt-1">
                    {previewCollection.name}
                  </h4>
                  <p className="text-[14px] text-on-surface-variant mt-2">
                    {previewCollection.description}
                  </p>
                  <div className="mt-4 pt-3 border-t border-outline-variant flex items-center justify-between text-[13px] font-mono">
                    <span>Tổng số mẫu: {previewCollection.productCount} SKU</span>
                    <span>Độ sẵn sàng hồ sơ: {previewCollection.readyPercent}%</span>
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
