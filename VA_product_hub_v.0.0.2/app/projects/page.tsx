'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import {
  Plus,
  Trash2,
  Download,
  Printer,
  FileSpreadsheet,
  ReceiptText,
  X,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { downloadTextFile, formatCurrency, toCsv } from '@/lib/format';
import { IMAGES } from '@/lib/seed-data';
import { FallbackImage } from '@/components/FallbackImage';
import { StockStatusBadge } from '@/components/StatusBadge';

export default function ProjectsPage() {
  const projects = useHubSelector((s) => s.projects);
  const products = useHubSelector((s) => s.products);
  const currency = useHubSelector((s) => s.settings.currency);
  const {
    addProductsToProject,
    addCustomBOQItem,
    updateBOQItem,
    removeBOQItem,
    updateProjectMeta,
    pushToast,
  } = useHubActions();

  const [selectedId, setSelectedId] = useState(projects[0]?.id || '');
  const [tab, setTab] = useState<'boq' | 'quote'>('boq');
  const [pickModalOpen, setPickModalOpen] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState('4');
  const [customPrice, setCustomPrice] = useState('1500000');

  const project = useMemo(
    () => projects.find((p) => p.id === selectedId) || projects[0],
    [projects, selectedId]
  );

  const { subtotal, discountAmount, vatAmount, grandTotal } = useMemo(() => {
    if (!project) {
      return { subtotal: 0, discountAmount: 0, vatAmount: 0, grandTotal: 0 };
    }
    const sub = project.items.reduce((s, it) => s + it.needed * it.unitPrice, 0);
    const disc = (sub * (project.discountPercent || 0)) / 100;
    const afterDisc = sub - disc + (project.installationFee || 0);
    const vat = (afterDisc * (project.vatPercent || 0)) / 100;
    return { subtotal: sub, discountAmount: disc, vatAmount: vat, grandTotal: afterDisc + vat };
  }, [project]);

  if (!project) {
    return (
      <div className="bg-surface border border-outline-variant rounded-md p-10 text-center">
        Chưa có dự án BOQ nào.
      </div>
    );
  }

  const handleExportQuoteCsv = () => {
    const headers = ['Hạng mục', 'SL cần', 'Tồn kho', 'Thiếu', 'Đơn giá', 'Thành tiền'];
    const rows = project.items.map((it) => [
      it.name,
      it.needed,
      it.available,
      Math.max(0, it.needed - it.available),
      it.unitPrice,
      it.needed * it.unitPrice,
    ]);
    rows.push(['Phí lắp đặt & vận chuyển', '', '', '', '', project.installationFee]);
    rows.push([`Chiết khấu (${project.discountPercent}%)`, '', '', '', '', -discountAmount]);
    rows.push([`VAT (${project.vatPercent}%)`, '', '', '', '', vatAmount]);
    rows.push(['TỔNG CỘNG BÁO GIÁ', '', '', '', '', grandTotal]);

    const csv = '\uFEFF' + toCsv(headers, rows);
    downloadTextFile(`${project.quoteNumber}.csv`, csv, 'text/csv;charset=utf-8;');
    pushToast(`Đã xuất báo giá ${project.quoteNumber}.csv`);
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    addCustomBOQItem(project.id, {
      name: customName.trim(),
      image: IMAGES.rattanLamp,
      needed: Math.max(1, Number(customQty) || 1),
      available: 0,
      unitPrice: Number(customPrice) || 0,
      isCustom: true,
    });
    setCustomName('');
    setCustomModalOpen(false);
  };

  return (
    <div className="space-y-5 page-enter">
      {/* Header & Project Switcher */}
      <div className="bg-surface border border-outline-variant rounded-md p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 sm:gap-4 print:border-0 print:p-0">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={project.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full sm:w-auto max-w-full font-display font-bold text-[17px] sm:text-[20px] text-on-surface bg-transparent border-b border-outline hover:border-primary focus:outline-none pr-2 cursor-pointer print:border-0"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <StockStatusBadge
              tone={
                project.status === 'ready'
                  ? 'emerald'
                  : project.status === 'in_progress'
                  ? 'amber'
                  : 'error'
              }
              label={project.statusLabel}
            />
          </div>
          <p className="text-[13px] text-on-surface-variant">
            Khách hàng: <strong className="text-on-surface">{project.client}</strong> • Hạn giao:{' '}
            <span className="font-mono">{project.dueDate}</span> • Báo giá:{' '}
            <span className="font-mono font-semibold text-primary">
              {project.quoteNumber} ({project.quoteVersion})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => setPickModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-outline bg-surface text-[12px] font-semibold hover:bg-surface-container"
          >
            <Plus className="w-3.5 h-3.5" />
            Chọn từ danh mục
          </button>
          <button
            type="button"
            onClick={() => setCustomModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm hạng mục riêng
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-outline-variant pb-3 print:hidden">
        {[
          { key: 'boq' as const, label: `Hạng mục BOQ & Kho (${project.items.length})`, icon: FileSpreadsheet },
          { key: 'quote' as const, label: `Lập Báo giá (${project.quoteNumber})`, icon: ReceiptText },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'boq' ? (
        <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-[11px] font-semibold uppercase text-on-surface-variant">
                  <th className="px-5 py-3">Hạng mục</th>
                  <th className="px-3 py-3 text-right">SL cần</th>
                  <th className="px-3 py-3 text-right">Tồn kho</th>
                  <th className="px-3 py-3 text-right">Còn thiếu</th>
                  <th className="px-3 py-3 text-right">Đơn giá</th>
                  <th className="px-3 py-3 text-right">Thành tiền</th>
                  <th className="px-3 py-3">Tình trạng nguồn</th>
                  <th className="px-4 py-3 text-right print:hidden">Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[13px]">
                {project.items.map((item) => {
                  const shortage = Math.max(0, item.needed - item.available);
                  return (
                    <tr key={item.id} className="hover:bg-surface-container-low/60">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded overflow-hidden border border-outline-variant shrink-0">
                            <FallbackImage src={item.image} alt={item.name} className="w-full h-full object-cover" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-on-surface truncate max-w-[260px]">
                              {item.name}
                            </div>
                            {item.isCustom && (
                              <div className="text-[11px] text-on-surface-variant">
                                Hạng mục riêng
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <input
                          type="number"
                          min={0}
                          value={item.needed}
                          onChange={(e) =>
                            updateBOQItem(project.id, item.id, {
                              needed: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-16 h-8 px-2 text-right rounded border border-outline font-mono tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-3 text-right">
                        <input
                          type="number"
                          min={0}
                          value={item.available}
                          onChange={(e) =>
                            updateBOQItem(project.id, item.id, {
                              available: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-16 h-8 px-2 text-right rounded border border-outline font-mono tabular-nums"
                        />
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-mono font-bold tabular-nums ${
                          shortage > 0 ? 'text-error' : 'text-emerald-700'
                        }`}
                      >
                        {shortage}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatCurrency(item.unitPrice, currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {formatCurrency(item.needed * item.unitPrice, currency)}
                      </td>
                      <td className="px-3 py-3">
                        <StockStatusBadge
                          tone={shortage === 0 ? 'emerald' : item.available > 0 ? 'amber' : 'error'}
                          label={shortage === 0 ? 'Đủ hàng' : 'Mua ngoài'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right print:hidden">
                        <button
                          type="button"
                          onClick={() => removeBOQItem(project.id, item.id)}
                          aria-label={`Gỡ ${item.name}`}
                          className="p-1.5 rounded text-on-surface-variant hover:text-error"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-surface-container-low border-t border-outline-variant font-semibold">
                  <td colSpan={5} className="px-5 py-3 text-right text-[13px]">
                    Tổng giá trị vật tư tạm tính
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-[15px] text-primary tabular-nums whitespace-nowrap">
                    {formatCurrency(subtotal, currency)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-surface border border-outline-variant rounded-md p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-outline-variant">
            <div>
              <div className="font-mono text-[11px] uppercase text-primary font-semibold">
                Báo giá chính thức • {project.quoteNumber} ({project.quoteVersion})
              </div>
              <h2 className="font-display font-bold text-[22px] text-on-surface mt-0.5">
                {project.name} — {project.client}
              </h2>
              <p className="text-[12px] text-on-surface-variant mt-0.5">
                Hiệu lực báo giá: {project.validDays} ngày kể từ ngày phát hành.
              </p>
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={handleExportQuoteCsv}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium hover:bg-surface-container"
              >
                <Download className="w-4 h-4" />
                Xuất CSV / Excel
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
              >
                <Printer className="w-4 h-4" />
                In / Xuất PDF
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-left border-collapse text-[13px]">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-[11px] font-semibold uppercase text-on-surface-variant">
                  <th className="px-4 py-2.5">Hạng mục sản phẩm</th>
                  <th className="px-4 py-2.5 text-right">SL</th>
                  <th className="px-4 py-2.5 text-right">Đơn giá</th>
                  <th className="px-4 py-2.5 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {project.items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-4 py-2.5 font-medium">{it.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{it.needed}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatCurrency(it.unitPrice, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatCurrency(it.needed * it.unitPrice, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 pt-4 border-t border-outline-variant">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 h-fit print:hidden">
              <label className="block">
                <span className="text-[11px] font-semibold uppercase text-on-surface-variant">
                  Phí lắp đặt
                </span>
                <input
                  type="number"
                  value={project.installationFee}
                  onChange={(e) =>
                    updateProjectMeta(project.id, {
                      installationFee: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mt-1 w-full h-9 px-2.5 rounded border border-outline font-mono text-[12px] tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold uppercase text-on-surface-variant">
                  Chiết khấu (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={project.discountPercent}
                  onChange={(e) =>
                    updateProjectMeta(project.id, {
                      discountPercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                    })
                  }
                  className="mt-1 w-full h-9 px-2.5 rounded border border-outline font-mono text-[12px] tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold uppercase text-on-surface-variant">
                  VAT (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={project.vatPercent}
                  onChange={(e) =>
                    updateProjectMeta(project.id, {
                      vatPercent: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                    })
                  }
                  className="mt-1 w-full h-9 px-2.5 rounded border border-outline font-mono text-[12px] tabular-nums"
                />
              </label>
            </div>

            <div className="space-y-2 text-[13px] bg-surface-container-low p-4 rounded-md border border-outline-variant">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Tạm tính hàng hóa</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(subtotal, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">
                  Chiết khấu ({project.discountPercent}%)
                </span>
                <span className="font-mono tabular-nums text-emerald-700">
                  -{formatCurrency(discountAmount, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Phí vận chuyển &amp; lắp đặt</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(project.installationFee, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Thuế VAT ({project.vatPercent}%)</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(vatAmount, currency)}
                </span>
              </div>
              <div className="flex justify-between pt-2.5 border-t border-outline-variant font-bold text-[16px]">
                <span>Tổng cộng báo giá</span>
                <span className="font-mono text-primary tabular-nums">
                  {formatCurrency(grandTotal, currency)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pick from Catalog Modal */}
      <AnimatePresence>
        {pickModalOpen && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPickModalOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-2.5 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <m.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-display font-bold text-[16px]">Chọn sản phẩm thêm vào BOQ</h3>
                <button type="button" onClick={() => setPickModalOpen(false)} className="p-1 rounded hover:bg-surface-container">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 max-h-96 overflow-y-auto divide-y divide-outline-variant">
                {products.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FallbackImage src={p.image} alt={p.name} className="w-10 h-10 rounded object-cover shrink-0 border border-outline-variant" />
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold truncate">{p.name}</div>
                        <div className="text-[11px] text-on-surface-variant">
                          {p.category} •{' '}
                          <span className="font-mono tabular-nums">
                            {formatCurrency(p.retailPrice, currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        addProductsToProject(project.id, [p.id]);
                        setPickModalOpen(false);
                      }}
                      className="h-8 px-3 rounded bg-primary text-on-primary text-[12px] font-semibold shrink-0"
                    >
                      + Thêm
                    </button>
                  </div>
                ))}
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Add Custom Item Modal */}
      <AnimatePresence>
        {customModalOpen && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCustomModalOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-2.5 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <m.form
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleAddCustom}
              className="w-full max-w-md max-h-[92dvh] flex flex-col bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-display font-bold text-[16px]">Thêm hạng mục tùy chỉnh</h3>
                <button type="button" onClick={() => setCustomModalOpen(false)} className="p-1 rounded hover:bg-surface-container">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3.5">
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
                    Tên hạng mục *
                  </span>
                  <input
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="VD: Ray đèn treo đồng thau đặt riêng"
                    className="mt-1 w-full h-9 px-3 rounded border border-outline text-[13px]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[12px] font-semibold uppercase text-on-surface-variant">Số lượng</span>
                    <input type="number" min={1} value={customQty} onChange={(e) => setCustomQty(e.target.value)} className="mt-1 w-full h-9 px-2.5 rounded border border-outline font-mono text-[12px]" />
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-semibold uppercase text-on-surface-variant">Đơn giá</span>
                    <input type="number" value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} className="mt-1 w-full h-9 px-2.5 rounded border border-outline font-mono text-[12px]" />
                  </label>
                </div>
              </div>
              <div className="px-5 py-3 border-t border-outline-variant bg-surface-container-low flex justify-end gap-2">
                <button type="button" onClick={() => setCustomModalOpen(false)} className="h-9 px-3.5 rounded border border-outline bg-surface text-[13px]">
                  Hủy
                </button>
                <button type="submit" className="h-9 px-4 rounded bg-primary text-on-primary text-[13px] font-semibold">
                  Thêm vào BOQ
                </button>
              </div>
            </m.form>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
