'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { useHub } from '@/lib/store';
import type { AttributeItem } from '@/lib/types';

export default function AttributesPage() {
  const { attributes, addAttribute, toggleAttributeRequired, deleteAttribute } = useHub();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [typeFilter, setTypeFilter] = useState<'ALL' | AttributeItem['dataType']>('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [dataType, setDataType] = useState<AttributeItem['dataType']>('Text / Spec');
  const [sampleValue, setSampleValue] = useState('');
  const [required, setRequired] = useState(true);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return attributes.filter((a) => {
      if (typeFilter !== 'ALL' && a.dataType !== typeFilter) return false;
      if (
        q &&
        !a.code.toLowerCase().includes(q) &&
        !a.name.toLowerCase().includes(q) &&
        !a.sampleValue.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [attributes, deferredQuery, typeFilter]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    addAttribute({
      code: code.trim().toLowerCase().replace(/\s+/g, '_'),
      name: name.trim(),
      dataType,
      sampleValue: sampleValue.trim() || 'Đang cập nhật',
      required,
    });
    setCode('');
    setName('');
    setSampleValue('');
    setModalOpen(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-[24px] text-on-surface tracking-tight">
            Thuộc tính kỹ thuật (Attributes)
          </h1>
          <p className="text-[13px] text-on-surface-variant mt-0.5">
            Chuẩn hóa từ điển trường dữ liệu kỹ thuật và quy tắc bắt buộc trên toàn bộ sản phẩm.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
        >
          <Plus className="w-4 h-4" />
          Thêm thuộc tính
        </button>
      </div>

      {/* Filter */}
      <div className="bg-surface border border-outline-variant rounded-md p-3.5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo mã, tên hoặc giá trị mẫu..."
            className="w-full h-9 pl-9 pr-3 rounded-md border border-outline-variant bg-surface-container-low text-[13px] focus:outline-none focus:bg-surface focus:border-primary"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          className="h-9 px-3 rounded-md border border-outline-variant bg-surface text-[13px]"
        >
          <option value="ALL">Tất cả kiểu dữ liệu</option>
          <option value="Select">Select</option>
          <option value="Multi-select">Multi-select</option>
          <option value="Text / Spec">Text / Spec</option>
          <option value="Number">Number</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-[11px] font-semibold uppercase text-on-surface-variant">
                <th className="px-5 py-3">Mã trường</th>
                <th className="px-4 py-3">Tên thuộc tính</th>
                <th className="px-4 py-3">Kiểu dữ liệu</th>
                <th className="px-4 py-3">Giá trị mẫu</th>
                <th className="px-4 py-3 text-right">Đã áp dụng</th>
                <th className="px-4 py-3">Bắt buộc</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px]">
              {filtered.map((attr) => (
                <tr key={attr.id} className="hover:bg-surface-container-low/60">
                  <td className="px-5 py-3 font-mono text-[12px] font-medium text-primary whitespace-nowrap">
                    {attr.code}
                  </td>
                  <td className="px-4 py-3 font-semibold text-on-surface">{attr.name}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-[11px] font-mono">
                      {attr.dataType}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-on-surface-variant max-w-[260px] truncate">
                    {attr.sampleValue}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {attr.appliedCount} SKU
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleAttributeRequired(attr.id)}
                      className={`h-6 w-11 rounded-full p-0.5 transition-colors flex items-center ${
                        attr.required ? 'bg-primary justify-end' : 'bg-outline justify-start'
                      }`}
                      aria-label={`Đổi trạng thái bắt buộc của ${attr.name}`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                    </button>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => deleteAttribute(attr.id)}
                      aria-label={`Xóa ${attr.name}`}
                      className="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Attribute Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleAdd}
              className="w-full max-w-md bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-display font-bold text-[16px]">Thêm thuộc tính mới</h3>
                <button type="button" onClick={() => setModalOpen(false)} className="p-1 rounded hover:bg-surface-container">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3.5">
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Mã thuộc tính *
                  </span>
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="VD: attr_ip_rating"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] font-mono"
                  />
                </label>
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Tên hiển thị *
                  </span>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Chuẩn chống ẩm IP"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
                  />
                </label>
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Kiểu dữ liệu
                  </span>
                  <select
                    value={dataType}
                    onChange={(e) => setDataType(e.target.value as AttributeItem['dataType'])}
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
                  >
                    <option value="Select">Select</option>
                    <option value="Multi-select">Multi-select</option>
                    <option value="Text / Spec">Text / Spec</option>
                    <option value="Number">Number</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Giá trị mẫu
                  </span>
                  <input
                    value={sampleValue}
                    onChange={(e) => setSampleValue(e.target.value)}
                    placeholder="VD: IP44, IP65"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
                  />
                </label>
                <label className="flex items-center gap-2 text-[13px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={required}
                    onChange={(e) => setRequired(e.target.checked)}
                    className="w-4 h-4 accent-primary"
                  />
                  <span>Bắt buộc khi kiểm tra Business Ready</span>
                </label>
              </div>
              <div className="px-5 py-3 border-t border-outline-variant bg-surface-container-low flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px]">
                  Hủy
                </button>
                <button type="submit" className="h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary">
                  Thêm thuộc tính
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
