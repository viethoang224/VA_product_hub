'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { Layers, Plus, Edit3, Trash2, X, Ruler, Sparkles } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { ProductStatusBadge } from './StatusBadge';
import type { Product, ProductStatus, VariantItem } from '@/lib/types';

interface ProductVariantsSectionProps {
  product: Product;
  variants: VariantItem[];
  currency: 'VND' | 'USD';
  onAdd: (input: {
    size: string;
    dimensions: string;
    material: string;
    price: number;
    status: ProductStatus;
  }) => void;
  onUpdate: (
    id: string,
    patch: {
      size: string;
      dimensions: string;
      material: string;
      price: number;
      status: ProductStatus;
    }
  ) => void;
  onDelete: (id: string) => void;
}

const SIZE_PRESETS = ['Size S', 'Size M', 'Size L', 'Size XL', 'Tiêu chuẩn'];

function resolveVariantFields(v: VariantItem) {
  const attrs = Array.isArray(v.attributes) ? v.attributes : [];
  const dimFallback = attrs.find((a) => /[×xØø]|cm|mm/i.test(a)) || '';
  const matFallback = attrs.find((a) => a !== dimFallback && !/^size\s/i.test(a)) || '';
  const sizeFallback = attrs.find((a) => /^size\s/i.test(a)) || 'Tiêu chuẩn';

  return {
    size: v.size || sizeFallback,
    dimensions: v.dimensions || dimFallback || '—',
    material: v.material || matFallback || '—',
  };
}

export function ProductVariantsSection({
  product,
  variants,
  currency,
  onAdd,
  onUpdate,
  onDelete,
}: ProductVariantsSectionProps) {
  const [sizeFilter, setSizeFilter] = useState<string>('ALL');
  const [materialFilter, setMaterialFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sizeInput, setSizeInput] = useState('Size M');
  const [dimensionsInput, setDimensionsInput] = useState(product.dimensions || '');
  const [materialInput, setMaterialInput] = useState(product.material || '');
  const [priceInput, setPriceInput] = useState(String(product.retailPrice || 0));
  const [statusInput, setStatusInput] = useState<ProductStatus>('ready');

  const resolvedList = useMemo(
    () => variants.map((v) => ({ raw: v, ...resolveVariantFields(v) })),
    [variants]
  );

  const uniqueSizes = useMemo(
    () => Array.from(new Set(resolvedList.map((item) => item.size).filter(Boolean))),
    [resolvedList]
  );

  const uniqueMaterials = useMemo(
    () =>
      Array.from(
        new Set(
          resolvedList
            .map((item) => item.material)
            .filter((m) => Boolean(m) && m !== '—')
        )
      ),
    [resolvedList]
  );

  const effectiveSizeFilter =
    sizeFilter !== 'ALL' && uniqueSizes.includes(sizeFilter) ? sizeFilter : 'ALL';
  const effectiveMaterialFilter =
    materialFilter !== 'ALL' && uniqueMaterials.includes(materialFilter)
      ? materialFilter
      : 'ALL';

  const filteredList = useMemo(
    () =>
      resolvedList.filter((item) => {
        if (effectiveSizeFilter !== 'ALL' && item.size !== effectiveSizeFilter) return false;
        if (effectiveMaterialFilter !== 'ALL' && item.material !== effectiveMaterialFilter)
          return false;
        return true;
      }),
    [resolvedList, effectiveSizeFilter, effectiveMaterialFilter]
  );

  const openCreateModal = () => {
    setEditingId(null);
    setSizeInput('Size M');
    setDimensionsInput(product.dimensions || '');
    setMaterialInput(product.material || '');
    setPriceInput(String(product.retailPrice || 0));
    setStatusInput('ready');
    setModalOpen(true);
  };

  const openEditModal = (v: VariantItem) => {
    const fields = resolveVariantFields(v);
    setEditingId(v.id);
    setSizeInput(fields.size);
    setDimensionsInput(fields.dimensions === '—' ? '' : fields.dimensions);
    setMaterialInput(fields.material === '—' ? '' : fields.material);
    setPriceInput(String(v.price || 0));
    setStatusInput(v.status);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      size: sizeInput.trim() || 'Tiêu chuẩn',
      dimensions: dimensionsInput.trim() || product.dimensions || '',
      material: materialInput.trim() || product.material || '',
      price: Number(priceInput) || 0,
      status: statusInput,
    };

    if (editingId) {
      onUpdate(editingId, payload);
    } else {
      onAdd(payload);
    }
    setModalOpen(false);
  };

  return (
    <section
      id="variants"
      className="bg-surface border border-outline-variant rounded-md overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="w-4 h-4 text-primary shrink-0" />
            <h2 className="font-display font-bold text-[16px] text-on-surface">
              Phiên bản theo Size, Kích thước &amp; Chất liệu
            </h2>
            <span className="font-mono text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-sm bg-surface-container text-on-surface-variant">
              {variants.length} phiên bản
            </span>
          </div>
          <p className="text-[12px] text-on-surface-variant">
            Quản lý các tùy chọn size, kích thước, chất liệu và giá bán lẻ tương ứng ngay trong chi tiết sản phẩm.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Thêm phiên bản
        </button>
      </div>

      {/* Quick Filters by Size & Material when multiple options exist */}
      {variants.length > 1 && (uniqueSizes.length > 1 || uniqueMaterials.length > 1) && (
        <div className="px-5 py-3 border-b border-outline-variant bg-surface-container-low/60 flex flex-wrap items-center gap-4">
          {uniqueSizes.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase text-on-surface-variant mr-1 inline-flex items-center gap-1">
                <Ruler className="w-3.5 h-3.5" />
                Size:
              </span>
              <button
                type="button"
                onClick={() => setSizeFilter('ALL')}
                className={`h-7 px-2.5 rounded text-[12px] font-medium transition-colors ${
                  effectiveSizeFilter === 'ALL'
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Tất cả
              </button>
              {uniqueSizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSizeFilter(sz)}
                  className={`h-7 px-2.5 rounded text-[12px] font-medium transition-colors ${
                    effectiveSizeFilter === sz
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          )}

          {uniqueMaterials.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase text-on-surface-variant mr-1 inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Chất liệu:
              </span>
              <button
                type="button"
                onClick={() => setMaterialFilter('ALL')}
                className={`h-7 px-2.5 rounded text-[12px] font-medium transition-colors ${
                  effectiveMaterialFilter === 'ALL'
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Tất cả
              </button>
              {uniqueMaterials.map((mat) => (
                <button
                  key={mat}
                  type="button"
                  onClick={() => setMaterialFilter(mat)}
                  className={`h-7 px-2.5 rounded text-[12px] font-medium transition-colors ${
                    effectiveMaterialFilter === mat
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {mat}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Variants Table or Empty State */}
      {variants.length === 0 ? (
        <div className="px-6 py-10 text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-md bg-surface-container flex items-center justify-center text-on-surface-variant">
            <Layers className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <div className="text-[14px] font-semibold text-on-surface">
              Sản phẩm hiện dùng 1 quy cách mặc định
            </div>
            <p className="text-[12px] text-on-surface-variant">
              Mặc định: <span className="font-medium text-on-surface">{product.material}</span> •{' '}
              <span className="font-mono text-on-surface">{product.dimensions}</span> •{' '}
              <span className="font-mono font-semibold text-primary">
                {formatCurrency(product.retailPrice, currency)}
              </span>
              . Thêm phiên bản nếu mẫu này có nhiều size, kích thước hoặc chất liệu khác nhau.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md border border-outline bg-surface text-[12px] font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm phiên bản theo size / chất liệu
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                <th className="px-5 py-3">Size</th>
                <th className="px-4 py-3">Kích thước</th>
                <th className="px-4 py-3">Chất liệu</th>
                <th className="px-4 py-3 text-right">Giá bán lẻ</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px]">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-on-surface-variant">
                    Không có phiên bản nào khớp với bộ lọc đang chọn.
                  </td>
                </tr>
              ) : (
                filteredList.map(({ raw, size, dimensions, material }) => (
                  <tr key={raw.id} className="hover:bg-surface-container-low/60 transition-colors">
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-sm bg-primary-container text-primary font-semibold text-[12px]">
                        {size}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[13px] text-on-surface whitespace-nowrap">
                      {dimensions}
                    </td>
                    <td className="px-4 py-3 font-medium text-on-surface">{material}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-primary tabular-nums whitespace-nowrap">
                      {formatCurrency(raw.price, currency)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <ProductStatusBadge status={raw.status} />
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(raw)}
                          aria-label={`Chỉnh sửa phiên bản ${size}`}
                          className="w-7 h-7 rounded flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(raw.id)}
                          aria-label={`Xóa phiên bản ${size}`}
                          className="w-7 h-7 rounded flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Variant Modal */}
      <AnimatePresence>
        {modalOpen && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-2.5 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <m.form
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSubmit}
              className="w-full max-w-md max-h-[92dvh] flex flex-col bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-[16px] text-on-surface">
                    {editingId ? 'Chỉnh sửa phiên bản' : 'Thêm phiên bản sản phẩm'}
                  </h3>
                  <p className="text-[11px] text-on-surface-variant truncate max-w-[300px]">
                    {product.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Đóng"
                  className="p-1 rounded hover:bg-surface-container text-on-surface-variant"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-4">
                <div>
                  <label className="block">
                    <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                      Size
                    </span>
                    <input
                      required
                      value={sizeInput}
                      onChange={(e) => setSizeInput(e.target.value)}
                      placeholder="VD: Size S, Size M, Size L, Tiêu chuẩn..."
                      className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {SIZE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSizeInput(preset)}
                        className={`h-6 px-2 rounded text-[11px] font-medium transition-colors ${
                          sizeInput === preset
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Kích thước chi tiết
                  </span>
                  <input
                    required
                    value={dimensionsInput}
                    onChange={(e) => setDimensionsInput(e.target.value)}
                    placeholder="VD: Ø45 × 38 cm hoặc 120 × 60 × 75 cm"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface font-mono text-[13px] focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Chất liệu / Hoàn thiện
                  </span>
                  <input
                    required
                    value={materialInput}
                    onChange={(e) => setMaterialInput(e.target.value)}
                    placeholder="VD: Mây tự nhiên, Gỗ sồi sơn đen mờ, Đệm Linen kem..."
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                      Giá bán lẻ (VND)
                    </span>
                    <input
                      type="number"
                      required
                      min={0}
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface font-mono text-[13px] tabular-nums focus:outline-none focus:border-primary"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                      Trạng thái
                    </span>
                    <select
                      value={statusInput}
                      onChange={(e) => setStatusInput(e.target.value as ProductStatus)}
                      className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                    >
                      <option value="ready">Sẵn sàng kinh doanh</option>
                      <option value="missing_actual">Thiếu hình ảnh thực tế</option>
                      <option value="missing_info">Thiếu thông tin sản phẩm</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="px-5 py-3 border-t border-outline-variant bg-surface-container-low flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium hover:bg-surface-container"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
                >
                  {editingId ? 'Lưu cập nhật' : 'Lưu phiên bản'}
                </button>
              </div>
            </m.form>
          </m.div>
        )}
      </AnimatePresence>
    </section>
  );
}
