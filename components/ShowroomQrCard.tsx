'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, QrCode } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import type { Product } from '@/lib/types';

export function buildProductQrPayload(product: Pick<Product, 'id' | 'sku'>): string {
  return `VAHUB:PRODUCT:${product.id}`;
}

export function parseProductQrPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const prefixMatch = /^VAHUB:PRODUCT:([a-zA-Z0-9_-]+)$/i.exec(trimmed);
  if (prefixMatch) return prefixMatch[1];

  const pathMatch = /\/products\/([a-zA-Z0-9_-]+)/i.exec(trimmed);
  if (pathMatch) return pathMatch[1];

  return trimmed;
}

export function ShowroomQrCard({
  product,
  currency,
}: {
  product: Product;
  currency: 'VND' | 'USD';
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const payload = buildProductQrPayload(product);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: {
        dark: '#0A1128',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [payload]);

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QR-Showroom-${product.id}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="bg-surface border border-outline-variant rounded-md p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-primary" />
          <h2 className="font-display font-bold text-[15px] text-on-surface">
            Tem QR Showroom
          </h2>
        </div>
        <span className="text-[11px] font-medium text-on-surface-variant">
          Quét tại quầy
        </span>
      </div>

      <div className="flex items-center gap-4 p-3 rounded-md border border-outline-variant bg-surface-container-low">
        <div className="w-24 h-24 rounded bg-white border border-outline-variant p-1.5 flex items-center justify-center shrink-0">
          {qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrDataUrl}
              alt={`Mã QR showroom cho ${product.name}`}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-full h-full skeleton-shimmer rounded-sm" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-[13px] font-semibold text-on-surface line-clamp-2">
            {product.name}
          </div>
          <div className="text-[11px] text-on-surface-variant">
            {product.dimensions} • {product.material}
          </div>
          <div className="font-mono font-bold text-[15px] text-primary tabular-nums pt-0.5">
            {formatCurrency(product.retailPrice, currency)}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleDownloadQr}
          disabled={!qrDataUrl}
          className="flex-1 h-8 px-3 rounded-md border border-outline bg-surface text-[12px] font-medium text-on-surface hover:bg-surface-container transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          Tải tem QR
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="flex-1 h-8 px-3 rounded-md bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary transition-colors inline-flex items-center justify-center gap-1.5"
        >
          <Printer className="w-3.5 h-3.5" />
          In nhãn mẫu
        </button>
      </div>
    </div>
  );
}
