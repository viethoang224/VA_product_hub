'use client';

import { useRef, useState } from 'react';
import {
  Upload,
  Download,
  FileSpreadsheet,
  FileJson,
  History,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { downloadTextFile, getStatusLabel, toCsv } from '@/lib/format';
import type { Product } from '@/lib/types';

function parseCsvSimple(text: string): Partial<Product>[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const obj: Partial<Product> = {};
    headers.forEach((h, idx) => {
      const val = cols[idx] || '';
      if (h.includes('sku')) obj.sku = val;
      else if (h.includes('tên') || h === 'name') obj.name = val;
      else if (h.includes('danh mục') || h === 'category') obj.category = val;
      else if (h.includes('chất liệu') || h === 'material') obj.material = val;
      else if (h.includes('kích thước') || h === 'dimensions') obj.dimensions = val;
      else if (h.includes('sỉ') || h === 'wholesale') obj.wholesalePrice = Number(val) || 0;
      else if (h.includes('lẻ') || h === 'retail') obj.retailPrice = Number(val) || 0;
    });
    return obj;
  });
}

export default function ImportExportPage() {
  const products = useHubSelector((s) => s.products);
  const media = useHubSelector((s) => s.media);
  const syncJobs = useHubSelector((s) => s.syncJobs);
  const { recordSyncJob, importProductsBatch, pushToast } = useHubActions();
  const [importMode, setImportMode] = useState('Tạo mới & cập nhật theo tên sản phẩm (Upsert)');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadTemplate = () => {
    const headers = ['name', 'category', 'material', 'dimensions', 'wholesale', 'retail'];
    const sample = [
      ['Đèn treo mây dáng nón', 'Đèn Decor', 'Mây tự nhiên', 'Ø38 × 30 cm', 890000, 1290000],
      ['Bình hoa gốm đất nung', 'Gốm sứ nghệ thuật', 'Gốm thô', 'Ø16 × 28 cm', 480000, 720000],
    ];
    downloadTextFile('va-import-template.csv', '\uFEFF' + toCsv(headers, sample), 'text/csv;charset=utf-8;');
    pushToast('Đã tải tệp mẫu va-import-template.csv (không cần điền mã SKU)');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      try {
        let rows: Partial<Product>[] = [];
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(content);
          rows = Array.isArray(parsed) ? parsed : [parsed];
        } else {
          rows = parseCsvSimple(content);
        }
        if (rows.length === 0) {
          pushToast('Tệp không chứa dòng dữ liệu hợp lệ.', 'warning');
          return;
        }
        importProductsBatch(rows, importMode, file.name);
      } catch {
        pushToast('Không thể đọc định dạng tệp đã chọn.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const exportCatalogCsv = () => {
    const headers = ['SKU', 'Tên sản phẩm', 'Danh mục', 'Chất liệu', 'Kích thước', 'Giá sỉ', 'Giá bán lẻ', 'Trạng thái'];
    const rows = products.map((p) => [
      p.sku, p.name, p.category, p.material, p.dimensions, p.wholesalePrice, p.retailPrice, getStatusLabel(p.status),
    ]);
    const filename = `va-catalog-full-${products.length}.csv`;
    downloadTextFile(filename, '\uFEFF' + toCsv(headers, rows), 'text/csv;charset=utf-8;');
    recordSyncJob({
      filename,
      type: 'Xuất danh mục',
      recordCountLabel: `${products.length} SKU`,
      actor: 'Minh Anh',
      status: 'success',
      statusLabel: 'Hoàn tất',
      format: 'CSV',
    });
    pushToast(`Đã xuất ${filename}`);
  };

  const exportCostMarginCsv = () => {
    const headers = ['SKU', 'Tên sản phẩm', 'Tổng giá vốn', 'Giá sỉ', 'Giá bán lẻ', 'Biên lợi nhuận lẻ (%)'];
    const rows = products.map((p) => {
      const cost = p.costItems.reduce((s, c) => s + c.amount, 0);
      const margin = p.retailPrice > 0 ? (((p.retailPrice - cost) / p.retailPrice) * 100).toFixed(1) : '0';
      return [p.sku, p.name, cost, p.wholesalePrice, p.retailPrice, margin];
    });
    const filename = 'va-cost-margin-report.csv';
    downloadTextFile(filename, '\uFEFF' + toCsv(headers, rows), 'text/csv;charset=utf-8;');
    recordSyncJob({
      filename,
      type: 'Xuất báo cáo giá',
      recordCountLabel: `${products.length} SKU`,
      actor: 'Minh Anh',
      status: 'success',
      statusLabel: 'Hoàn tất',
      format: 'CSV',
    });
    pushToast(`Đã xuất ${filename}`);
  };

  const exportMediaJson = () => {
    const payload = { exportedAt: new Date().toISOString(), products3D: products.filter((p) => p.has3D), media };
    const filename = 'va-3d-media-manifest.json';
    downloadTextFile(filename, JSON.stringify(payload, null, 2), 'application/json');
    recordSyncJob({
      filename,
      type: 'Xuất Media/3D JSON',
      recordCountLabel: `${media.length} tệp`,
      actor: 'Minh Anh',
      status: 'success',
      statusLabel: 'Hoàn tất',
      format: 'JSON',
    });
    pushToast(`Đã xuất ${filename}`);
  };

  return (
    <div className="space-y-5 page-enter">
      <div>
        <h1 className="font-display font-bold text-[20px] sm:text-[24px] text-on-surface tracking-tight">
          Nhập / Xuất dữ liệu (Import &amp; Export)
        </h1>
        <p className="text-[13px] text-on-surface-variant mt-0.5">
          Đồng bộ hàng loạt danh mục sản phẩm, bảng giá thành và manifest tài nguyên 3D / Media.
        </p>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface border border-outline-variant rounded-md p-4">
          <div className="text-[11px] font-semibold uppercase text-on-surface-variant">Tổng SKU sẵn sàng xuất</div>
          <div className="font-display font-bold text-[26px] text-on-surface mt-1 tabular-nums">{products.length}</div>
        </div>
        <div className="bg-surface border border-outline-variant rounded-md p-4">
          <div className="text-[11px] font-semibold uppercase text-on-surface-variant">Tài nguyên Media &amp; 3D</div>
          <div className="font-display font-bold text-[26px] text-primary mt-1 tabular-nums">{media.length}</div>
        </div>
        <div className="bg-surface border border-outline-variant rounded-md p-4">
          <div className="text-[11px] font-semibold uppercase text-on-surface-variant">Lượt đồng bộ đã ghi</div>
          <div className="font-display font-bold text-[26px] text-emerald-700 mt-1 tabular-nums">{syncJobs.length}</div>
        </div>
      </div>

      {/* Import Box + Quick Exports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-surface border border-outline-variant rounded-md p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-[16px]">Nhập dữ liệu sản phẩm (CSV / JSON)</h2>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="text-[12px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              Tải tệp mẫu CSV
            </button>
          </div>

          <label className="block">
            <span className="text-[12px] font-semibold uppercase text-on-surface-variant">
              Chế độ xử lý bản ghi
            </span>
            <select
              value={importMode}
              onChange={(e) => setImportMode(e.target.value)}
              className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
            >
              <option>Tạo mới &amp; cập nhật theo tên sản phẩm (Upsert)</option>
              <option>Chỉ cập nhật giá thành &amp; giá bán</option>
              <option>Chỉ tạo mới sản phẩm chưa tồn tại</option>
            </select>
          </label>

          <div
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed border-outline rounded-md p-8 text-center cursor-pointer hover:border-primary hover:bg-primary-container/20 transition-colors"
          >
            <Upload className="w-8 h-8 text-primary mx-auto mb-2" />
            <div className="text-[14px] font-semibold text-on-surface">
              Nhấn để chọn tệp .CSV hoặc .JSON từ máy tính
            </div>
            <p className="text-[12px] text-on-surface-variant mt-1">
              Tự động phân tích cột name, category, material, dimensions, wholesale, retail — mã SKU tự động cấp theo quy tắc hệ thống.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.json"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="bg-surface border border-outline-variant rounded-md p-4 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
              <div>
                <div className="text-[13px] font-semibold">Danh mục sản phẩm (CSV)</div>
                <div className="text-[12px] text-on-surface-variant">Đủ thông số, giá bán và trạng thái.</div>
              </div>
            </div>
            <button type="button" onClick={exportCatalogCsv} className="h-8 px-3 rounded bg-primary text-on-primary text-[12px] font-semibold shrink-0">
              Xuất CSV
            </button>
          </div>
          <div className="bg-surface border border-outline-variant rounded-md p-4 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
              <div>
                <div className="text-[13px] font-semibold">Báo cáo giá vốn &amp; Margin</div>
                <div className="text-[12px] text-on-surface-variant">Tổng COGS, giá sỉ/lẻ và biên lợi nhuận.</div>
              </div>
            </div>
            <button type="button" onClick={exportCostMarginCsv} className="h-8 px-3 rounded border border-outline bg-surface text-[12px] font-semibold shrink-0 hover:bg-surface-container">
              Xuất CSV
            </button>
          </div>
          <div className="bg-surface border border-outline-variant rounded-md p-4 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <FileJson className="w-5 h-5 text-primary mt-0.5 shrink-0" />
              <div>
                <div className="text-[13px] font-semibold">Manifest 3D &amp; Media (JSON)</div>
                <div className="text-[12px] text-on-surface-variant">Liên kết tệp GLB, ảnh tham chiếu &amp; nhãn.</div>
              </div>
            </div>
            <button type="button" onClick={exportMediaJson} className="h-8 px-3 rounded border border-outline bg-surface text-[12px] font-semibold shrink-0 hover:bg-surface-container">
              Xuất JSON
            </button>
          </div>
        </div>
      </div>

      {/* Sync History */}
      <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline-variant flex items-center gap-2">
          <History className="w-4 h-4 text-primary" />
          <h2 className="font-display font-bold text-[15px]">Lịch sử đồng bộ &amp; Xuất tệp</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-[11px] font-semibold uppercase text-on-surface-variant">
                <th className="px-5 py-2.5">Tên tệp</th>
                <th className="px-4 py-2.5">Loại tác vụ</th>
                <th className="px-4 py-2.5">Định dạng</th>
                <th className="px-4 py-2.5">Số bản ghi</th>
                <th className="px-4 py-2.5">Người thực hiện</th>
                <th className="px-4 py-2.5">Thời gian</th>
                <th className="px-5 py-2.5">Kết quả</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {syncJobs.map((job) => (
                <tr key={job.id}>
                  <td className="px-5 py-3 font-mono text-[12px] text-primary font-medium">{job.filename}</td>
                  <td className="px-4 py-3">{job.type}</td>
                  <td className="px-4 py-3 font-mono text-[11px]">{job.format}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{job.recordCountLabel}</td>
                  <td className="px-4 py-3 text-on-surface-variant">{job.actor}</td>
                  <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant whitespace-nowrap">{job.timestamp}</td>
                  <td className="px-5 py-3">
                    {job.status === 'success' ? (
                      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {job.statusLabel}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-amber-700">
                        <AlertTriangle className="w-3.5 h-3.5" /> {job.statusLabel}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
