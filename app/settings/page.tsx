'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Save, RotateCcw, Trash2, ShieldCheck, Globe, HardDrive } from 'lucide-react';
import { useHub } from '@/lib/store';
import type { SystemSettings } from '@/lib/types';

export default function SettingsPage() {
  const { settings, saveSettings, resetDefaults, pushToast } = useHub();
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-5 max-w-4xl"
    >
      <div>
        <h1 className="font-display font-bold text-[24px] text-on-surface tracking-tight">
          Cài đặt hệ thống
        </h1>
        <p className="text-[13px] text-on-surface-variant mt-0.5">
          Cấu hình thông tin Workspace, tiền tệ, quy tắc đánh giá Business Ready và tích hợp lưu trữ CDN.
        </p>
      </div>

      <SettingsForm
        key={JSON.stringify(settings)}
        initialSettings={settings}
        onSave={saveSettings}
        onClearCache={() => pushToast('Đã dọn bộ nhớ đệm hình ảnh Media tạm thời.', 'info')}
        onOpenReset={() => setConfirmResetOpen(true)}
      />

      {/* Custom Reset Confirmation Modal */}
      <AnimatePresence>
        {confirmResetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setConfirmResetOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-surface rounded-lg border border-outline-variant shadow-lg p-6 space-y-4"
            >
              <h3 className="font-display font-bold text-[18px] text-on-surface">
                Xác nhận khôi phục dữ liệu mặc định?
              </h3>
              <p className="text-[13px] text-on-surface-variant">
                Toàn bộ thay đổi cục bộ trên trình duyệt (sản phẩm mới, BOQ, cài đặt, người dùng) sẽ được đưa về dữ liệu mẫu ban đầu.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="h-9 px-4 rounded-md border border-outline bg-surface text-[13px] font-medium"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetDefaults();
                    setConfirmResetOpen(false);
                  }}
                  className="h-9 px-4 rounded-md bg-error text-white text-[13px] font-semibold"
                >
                  Khôi phục ngay
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function SettingsForm({
  initialSettings,
  onSave,
  onClearCache,
  onOpenReset,
}: {
  initialSettings: SystemSettings;
  onSave: (patch: Partial<SystemSettings>) => void;
  onClearCache: () => void;
  onOpenReset: () => void;
}) {
  const [form, setForm] = useState<SystemSettings>(initialSettings);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(form);
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* General Settings */}
      <section className="bg-surface border border-outline-variant rounded-md p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-outline-variant">
          <Globe className="w-4 h-4 text-primary" />
          <h2 className="font-display font-bold text-[16px]">Cấu hình chung Workspace</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
              Tên tổ chức / Workspace
            </span>
            <input
              value={form.orgName}
              onChange={(e) => setForm((f) => ({ ...f, orgName: e.target.value }))}
              className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
              Quy tắc sinh mã SKU tự động
            </span>
            <input
              value={form.skuPrefix}
              onChange={(e) => setForm((f) => ({ ...f, skuPrefix: e.target.value }))}
              className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface font-mono text-[13px]"
            />
            <span className="mt-1 block text-[11px] text-on-surface-variant">
              Áp dụng tự động cho biểu mẫu thêm sản phẩm, chuyển đổi Capture, tạo biến thể và nhập CSV.
            </span>
          </label>
          <label className="block">
            <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
              Đơn vị tiền tệ hiển thị
            </span>
            <select
              value={form.currency}
              onChange={(e) =>
                setForm((f) => ({ ...f, currency: e.target.value as 'VND' | 'USD' }))
              }
              className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
            >
              <option value="VND">VND (₫)</option>
              <option value="USD">USD ($)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
              Ngôn ngữ giao diện
            </span>
            <select
              value={form.language}
              onChange={(e) =>
                setForm((f) => ({ ...f, language: e.target.value as 'vi-VN' | 'en-US' }))
              }
              className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
            >
              <option value="vi-VN">Tiếng Việt (vi-VN)</option>
              <option value="en-US">English (en-US)</option>
            </select>
          </label>
        </div>
      </section>

      {/* Business Readiness Rules */}
      <section className="bg-surface border border-outline-variant rounded-md p-5 space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-outline-variant">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <h2 className="font-display font-bold text-[16px]">
            Quy tắc Business Readiness (tự động tính lại toàn bộ SKU)
          </h2>
        </div>

        <label className="flex items-start gap-3 p-2.5 rounded hover:bg-surface-container-low cursor-pointer">
          <input
            type="checkbox"
            checked={form.requireActualPhoto}
            onChange={(e) => setForm((f) => ({ ...f, requireActualPhoto: e.target.checked }))}
            className="mt-0.5 w-4 h-4 accent-primary"
          />
          <div>
            <div className="text-[13px] font-semibold text-on-surface">
              Bắt buộc ảnh chụp thực tế từ xưởng / showroom
            </div>
            <div className="text-[12px] text-on-surface-variant">
              SKU thiếu ảnh thực tế sẽ bị gắn nhãn &ldquo;Thiếu hình ảnh thực tế&rdquo;.
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 p-2.5 rounded hover:bg-surface-container-low cursor-pointer">
          <input
            type="checkbox"
            checked={form.requireCostAndSpecs}
            onChange={(e) => setForm((f) => ({ ...f, requireCostAndSpecs: e.target.checked }))}
            className="mt-0.5 w-4 h-4 accent-primary"
          />
          <div>
            <div className="text-[13px] font-semibold text-on-surface">
              Bắt buộc đủ giá vốn (COGS), giá bán lẻ và thông số kích thước
            </div>
            <div className="text-[12px] text-on-surface-variant">
              Ngăn chặn xuất báo giá cho sản phẩm chưa có cấu phần giá thành.
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 p-2.5 rounded hover:bg-surface-container-low cursor-pointer">
          <input
            type="checkbox"
            checked={form.require3DForLightingAndFurniture}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                require3DForLightingAndFurniture: e.target.checked,
              }))
            }
            className="mt-0.5 w-4 h-4 accent-primary"
          />
          <div>
            <div className="text-[13px] font-semibold text-on-surface">
              Yêu cầu mô hình 3D (.GLB) cho nhóm Đèn Decor &amp; Nội thất gỗ
            </div>
            <div className="text-[12px] text-on-surface-variant">
              Hỗ trợ tư vấn dự án biệt thự, nhà hàng và lookbook trực quan.
            </div>
          </div>
        </label>
      </section>

      {/* CDN & Webhook */}
      <section className="bg-surface border border-outline-variant rounded-md p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-outline-variant">
          <HardDrive className="w-4 h-4 text-primary" />
          <h2 className="font-display font-bold text-[16px]">Media CDN, Webhook &amp; Sao lưu</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
              Media CDN Endpoint
            </span>
            <input
              value={form.cdnUrl}
              onChange={(e) => setForm((f) => ({ ...f, cdnUrl: e.target.value }))}
              className="mt-1 w-full h-9 px-3 rounded-md border border-outline font-mono text-[12px]"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
              Webhook đồng bộ BOQ / ERP
            </span>
            <input
              value={form.webhookUrl}
              onChange={(e) => setForm((f) => ({ ...f, webhookUrl: e.target.value }))}
              className="mt-1 w-full h-9 px-3 rounded-md border border-outline font-mono text-[12px]"
            />
          </label>
        </div>

        <label className="flex items-center gap-2.5 text-[13px] cursor-pointer">
          <input
            type="checkbox"
            checked={form.autoBackupDaily}
            onChange={(e) => setForm((f) => ({ ...f, autoBackupDaily: e.target.checked }))}
            className="w-4 h-4 accent-primary"
          />
          <span>Tự động sao lưu snapshot dữ liệu PIM mỗi ngày lúc 02:00</span>
        </label>
      </section>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClearCache}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium hover:bg-surface-container"
          >
            <Trash2 className="w-4 h-4" />
            Xóa cache Media
          </button>
          <button
            type="button"
            onClick={onOpenReset}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-error/40 text-error bg-surface text-[13px] font-medium hover:bg-error/10"
          >
            <RotateCcw className="w-4 h-4" />
            Khôi phục mặc định
          </button>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 h-9 px-5 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
        >
          <Save className="w-4 h-4" />
          Lưu cấu hình
        </button>
      </div>
    </form>
  );
}
