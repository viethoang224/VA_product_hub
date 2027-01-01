'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Save,
  CheckCircle2,
  AlertCircle,
  Camera,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { formatCurrency } from '@/lib/format';
import { FallbackImage } from '@/components/FallbackImage';
import { PhotoReviewStatusText, ProductStatusBadge } from '@/components/StatusBadge';
import { ShowroomQrCard } from '@/components/ShowroomQrCard';
import { ProductVariantsSection } from '@/components/ProductVariantsSection';
import type { CostItem, Product } from '@/lib/types';

const ActualPhotosWorkspace = dynamic(
  () => import('@/components/ActualPhotosWorkspace').then((mod) => mod.ActualPhotosWorkspace),
  {
    ssr: false,
    loading: () => (
      <div className="bg-surface border border-outline-variant rounded-md p-6 space-y-4">
        <div className="h-5 w-48 rounded skeleton-shimmer" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="aspect-[4/3] rounded-md skeleton-shimmer" />
          <div className="aspect-[4/3] rounded-md skeleton-shimmer" />
          <div className="aspect-[4/3] rounded-md skeleton-shimmer" />
        </div>
      </div>
    ),
  }
);

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const products = useHubSelector((s) => s.products);

  const product = useMemo(
    () => products.find((p) => p.id === params.id || p.sku === params.id),
    [products, params.id]
  );

  if (!product) {
    return (
      <div className="bg-surface border border-outline-variant rounded-md p-10 text-center space-y-3">
        <h1 className="font-display font-bold text-[20px]">Không tìm thấy sản phẩm</h1>
        <p className="text-[13px] text-on-surface-variant">
          Mã sản phẩm &ldquo;{params.id}&rdquo; không tồn tại hoặc đã bị xóa.
        </p>
        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại danh mục
        </Link>
      </div>
    );
  }

  return <ProductDetailEditor key={product.id} product={product} />;
}

function ProductDetailEditor({ product }: { product: Product }) {
  const router = useRouter();
  const currency = useHubSelector((s) => s.settings.currency);
  const variants = useHubSelector((s) => s.variants);
  const media = useHubSelector((s) => s.media);
  const {
    updateProductCosts,
    updateProductActualPhotos,
    addVariant,
    updateVariant,
    deleteVariant,
  } = useHubActions();

  const productVariants = useMemo(
    () => variants.filter((v) => v.productId === product.id),
    [variants, product.id]
  );

  const linkedMedia = useMemo(
    () => media.filter((m) => m.syncedProductId === product.id || m.linkedSku === product.sku),
    [media, product.id, product.sku]
  );

  const [tab, setTab] = useState<'info' | 'verify'>('info');
  const [costItems, setCostItems] = useState<CostItem[]>(product.costItems);
  const [wholesalePrice, setWholesalePrice] = useState(product.wholesalePrice);
  const [retailPrice, setRetailPrice] = useState(product.retailPrice);

  const actualPhotos = useMemo(() => {
    if (Array.isArray(product.actualImages) && product.actualImages.length > 0) {
      return product.actualImages;
    }
    return product.actualImage ? [product.actualImage] : [];
  }, [product.actualImages, product.actualImage]);

  const totalCost = costItems.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const wholesaleMargin =
    wholesalePrice > 0 ? ((wholesalePrice - totalCost) / wholesalePrice) * 100 : 0;
  const retailMargin = retailPrice > 0 ? ((retailPrice - totalCost) / retailPrice) * 100 : 0;

  const readinessChecks = [
    {
      label: 'Đầy đủ thông số kích thước & chất liệu',
      passed: Boolean(product.dimensions && product.material),
    },
    {
      label: 'Cấu phần giá thành & giá bán lẻ hợp lệ',
      passed: totalCost > 0 && retailPrice > 0,
    },
    {
      label: 'Ảnh thực tế sản phẩm đạt chuẩn (không bị từ chối)',
      passed:
        product.verificationStatus === 'approved' ||
        (actualPhotos.length > 0 && product.verificationStatus !== 'revision'),
    },
  ];

  const handleSaveCosts = () => {
    updateProductCosts(product.id, costItems, wholesalePrice, retailPrice);
  };

  return (
    <div className="space-y-5 page-enter">
      {/* Contextual Top Bar */}
      <div className="bg-surface border border-outline-variant rounded-md p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => router.push('/products')}
            aria-label="Quay lại danh mục"
            className="w-9 h-9 rounded-md border border-outline bg-surface flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-[12px] font-semibold text-primary">
                {product.sku}
              </span>
              <ProductStatusBadge status={product.status} />
              <span className="text-on-surface-variant" aria-hidden="true">·</span>
              <PhotoReviewStatusText
                status={product.verificationStatus}
                note={product.verificationNote}
              />
            </div>
            <h1 className="font-display font-bold text-[19px] sm:text-[22px] text-on-surface leading-tight mt-0.5">
              {product.name}
            </h1>
            <p className="text-[12px] text-on-surface-variant mt-0.5">
              {product.category} • Cập nhật lần cuối: {product.updatedAt}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveCosts}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
          >
            <Save className="w-4 h-4" />
            Lưu thay đổi
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-outline-variant pb-3">
        {[
          { key: 'info', label: 'Thông tin & Giá thành', icon: FileText },
          {
            key: 'verify',
            label: 'Ảnh thực tế',
            icon: Camera,
            count: actualPhotos.length + (product.actualVideos?.length || 0),
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              {typeof t.count === 'number' && t.count > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded-sm ${
                    active
                      ? 'bg-white/20 text-on-primary'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Photo Review Inline Callout on Info Tab when Pending or Rejected */}
      {tab === 'info' && product.verificationStatus !== 'approved' && (
        <div
          className={`rounded-md border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            product.verificationStatus === 'revision'
              ? 'bg-red-50/75 border-red-200'
              : 'bg-amber-50/75 border-amber-200'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <PhotoReviewStatusText
                status={product.verificationStatus}
                note={product.verificationNote}
              />
              {product.verifiedBy && (
                <span className="text-[11px] text-on-surface-variant">
                  · Quản lý: <strong className="text-on-surface">{product.verifiedBy}</strong>
                  {product.verifiedAt ? ` (${product.verifiedAt})` : ''}
                </span>
              )}
            </div>
            <p className="text-[12px] text-on-surface-variant">
              {product.verificationNote ||
                (product.verificationStatus === 'revision'
                  ? 'Hình ảnh mẫu bị từ chối. Vui lòng mở tab Ảnh thực tế để chụp hoặc tải lại ảnh đạt chuẩn.'
                  : 'Ảnh thực tế đã gửi và đang chờ quản lý phê duyệt trong Media Management.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTab('verify')}
            className="h-8 px-3 rounded-md border border-outline bg-surface text-[12px] font-semibold text-on-surface hover:bg-surface-container transition-colors whitespace-nowrap shrink-0"
          >
            Mở tab Ảnh thực tế
          </button>
        </div>
      )}

      {/* Tab 1: Info & Costs */}
      {tab === 'info' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left column: overview + readiness */}
          <div className="xl:col-span-5 space-y-5">
            <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
              <div className="h-52 sm:h-64 bg-surface-container">
                <FallbackImage
                  src={product.image}
                  alt={product.name}
                  priority
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 grid grid-cols-2 gap-3 text-[13px]">
                <div>
                  <div className="text-[11px] uppercase text-on-surface-variant font-semibold">
                    Chất liệu
                  </div>
                  <div className="font-medium text-on-surface mt-0.5">{product.material}</div>
                </div>
                <div>
                  <div className="text-[11px] uppercase text-on-surface-variant font-semibold">
                    Kích thước
                  </div>
                  <div className="font-mono font-medium text-on-surface mt-0.5">
                    {product.dimensions}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase text-on-surface-variant font-semibold">
                    Trọng lượng
                  </div>
                  <div className="font-mono font-medium text-on-surface mt-0.5">
                    {product.weightKg > 0 ? `${product.weightKg} kg` : 'Chưa cập nhật'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase text-on-surface-variant font-semibold">
                    MOQ
                  </div>
                  <div className="font-medium text-on-surface mt-0.5">
                    {product.moq || 'Chưa cập nhật'}
                  </div>
                </div>
                <div className="col-span-2 pt-2 border-t border-outline-variant">
                  <div className="text-[11px] uppercase text-on-surface-variant font-semibold">
                    Nhà cung cấp / Xưởng sản xuất
                  </div>
                  <div className="font-medium text-on-surface mt-0.5">
                    {product.supplier || 'Chưa cập nhật'}
                  </div>
                </div>
              </div>
            </div>

            <ShowroomQrCard product={product} currency={currency} />

            <div className="bg-surface border border-outline-variant rounded-md p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  <h2 className="font-display font-bold text-[15px]">Business Readiness Check</h2>
                </div>
                <span className="font-mono font-bold text-[14px] text-primary tabular-nums">
                  {product.completeness}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    product.completeness >= 95 ? 'bg-emerald-700' : 'bg-amber-600'
                  }`}
                  style={{ width: `${product.completeness}%` }}
                />
              </div>
              <ul className="space-y-2 pt-1">
                {readinessChecks.map((item) => (
                  <li key={item.label} className="flex items-center gap-2 text-[13px]">
                    {item.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                    )}
                    <span className={item.passed ? 'text-on-surface' : 'text-on-surface-variant'}>
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right column: Cost Management */}
          <div className="xl:col-span-7 space-y-5">
            <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
                <div>
                  <h2 className="font-display font-bold text-[16px]">
                    Cấu phần giá thành (Cost Management)
                  </h2>
                  <p className="text-[12px] text-on-surface-variant">
                    Điều chỉnh trực tiếp chi phí sản xuất và giá bán để tính tự động biên lợi nhuận gộp.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveCosts}
                  className="h-8 px-3.5 rounded-md bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary"
                >
                  Lưu giá thành
                </button>
              </div>

              <div className="divide-y divide-outline-variant">
                {costItems.map((item) => (
                  <div
                    key={item.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-[13px] text-on-surface">{item.label}</div>
                      <div className="text-[12px] text-on-surface-variant">{item.description}</div>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <input
                        type="number"
                        value={item.amount}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setCostItems((prev) =>
                            prev.map((c) => (c.id === item.id ? { ...c, amount: val } : c))
                          );
                        }}
                        className="flex-1 sm:flex-none sm:w-40 h-9 px-3 text-right rounded-md border border-outline bg-surface font-mono text-[13px] tabular-nums focus:outline-none focus:border-primary"
                      />
                      <span className="text-[12px] text-on-surface-variant font-mono shrink-0">VND</span>
                    </div>
                  </div>
                ))}

                <div className="px-5 py-3.5 bg-surface-container-low flex items-center justify-between">
                  <span className="font-semibold text-[13px] text-on-surface">
                    Tổng giá vốn (Total COGS)
                  </span>
                  <span className="font-mono font-bold text-[16px] text-on-surface tabular-nums">
                    {formatCurrency(totalCost, currency)}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-surface border border-outline-variant rounded-md p-5 space-y-3">
                <div className="text-[12px] font-semibold uppercase text-on-surface-variant">
                  Giá sỉ (Wholesale Price)
                </div>
                <input
                  type="number"
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(Number(e.target.value) || 0)}
                  className="w-full h-10 px-3 rounded-md border border-outline font-mono font-bold text-[16px] tabular-nums focus:outline-none focus:border-primary"
                />
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-on-surface-variant">Biên lợi nhuận sỉ</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      wholesaleMargin >= 25 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {wholesaleMargin.toFixed(1)}%
                  </span>
                </div>
              </div>

              <div className="bg-surface border border-primary/40 rounded-md p-5 space-y-3">
                <div className="text-[12px] font-semibold uppercase text-primary">
                  Giá bán lẻ (Retail Price)
                </div>
                <input
                  type="number"
                  value={retailPrice}
                  onChange={(e) => setRetailPrice(Number(e.target.value) || 0)}
                  className="w-full h-10 px-3 rounded-md border border-primary font-mono font-bold text-[16px] tabular-nums focus:outline-none"
                />
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-on-surface-variant">Biên lợi nhuận lẻ</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      retailMargin >= 40 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {retailMargin.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width Product Versions by Size, Dimensions & Material */}
          <div className="xl:col-span-12">
            <ProductVariantsSection
              product={product}
              variants={productVariants}
              currency={currency}
              onAdd={(input) =>
                addVariant({
                  productId: product.id,
                  size: input.size,
                  dimensions: input.dimensions,
                  material: input.material,
                  price: input.price,
                  status: input.status,
                })
              }
              onUpdate={(id, patch) => updateVariant(id, patch)}
              onDelete={(id) => deleteVariant(id)}
            />
          </div>
        </div>
      )}

      {/* Tab 2: Actual Photos & Synced Sample Videos */}
      {tab === 'verify' && (
        <ActualPhotosWorkspace
          productName={product.name}
          photos={actualPhotos}
          syncedVideos={product.actualVideos || []}
          verificationStatus={product.verificationStatus}
          verificationNote={product.verificationNote}
          verifiedBy={product.verifiedBy}
          verifiedAt={product.verifiedAt}
          linkedMedia={linkedMedia}
          onChangePhotos={(nextPhotos, toastMessage, meta) =>
            updateProductActualPhotos(product.id, nextPhotos, toastMessage, meta)
          }
        />
      )}
    </div>
  );
}
