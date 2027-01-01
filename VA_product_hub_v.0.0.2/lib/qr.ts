import type { Product } from './types';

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

const qrCache = new Map<string, string>();
const MAX_QR_CACHE = 64;

export async function generateQrDataUrl(
  payload: string,
  width = 240
): Promise<string> {
  const cacheKey = `${width}:${payload}`;
  const cached = qrCache.get(cacheKey);
  if (cached) return cached;

  const QRCode = (await import('qrcode')).default;
  const dataUrl = await QRCode.toDataURL(payload, {
    width,
    margin: 1,
    color: {
      dark: '#0A1128',
      light: '#FFFFFF',
    },
  });

  if (qrCache.size >= MAX_QR_CACHE) {
    const firstKey = qrCache.keys().next().value;
    if (firstKey) qrCache.delete(firstKey);
  }
  qrCache.set(cacheKey, dataUrl);
  return dataUrl;
}
