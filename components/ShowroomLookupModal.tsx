'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  Camera,
  Upload,
  QrCode,
  Sparkles,
  X,
  ArrowUpRight,
  Plus,
  Inbox,
  CheckCircle2,
  Eye,
  EyeOff,
  Box,
  Loader2,
  ScanLine,
  AlertCircle,
} from 'lucide-react';
import { useHub, useHubOverlay } from '@/lib/store';
import { formatCurrency } from '@/lib/format';
import type { Product } from '@/lib/types';
import { FallbackImage } from './FallbackImage';
import { ProductStatusBadge } from './StatusBadge';
import { buildProductQrPayload, parseProductQrPayload } from './ShowroomQrCard';

interface VisualSearchMatch {
  productId: string;
  similarity: number;
  matchType: 'exact' | 'similar' | 'alternative';
  reason: string;
}

interface VisualSearchResponse {
  detectedTitle: string;
  detectedCategory: string;
  detectedMaterial: string;
  detectedDimensions: string;
  detectedColor: string;
  detectedStyle: string;
  exactMatchFound: boolean;
  summary: string;
  matches: VisualSearchMatch[];
}

function compressImageToJpeg(dataUrl: string, maxEdge = 960, quality = 0.84): Promise<string> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) {
        resolve(dataUrl);
        return;
      }
      const scale = Math.min(1, maxEdge / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      try {
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function fetchImageAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Không đọc được ảnh mẫu.'));
    };
    reader.onerror = () => reject(new Error('Không đọc được ảnh mẫu.'));
    reader.readAsDataURL(blob);
  });
}

export function ShowroomLookupModal() {
  const { visualSearchOpen, visualSearchTab, closeVisualSearch } = useHubOverlay();

  return (
    <AnimatePresence>
      {visualSearchOpen && (
        <ShowroomLookupDialog
          initialTab={visualSearchTab}
          onClose={closeVisualSearch}
        />
      )}
    </AnimatePresence>
  );
}

function ShowroomLookupDialog({
  initialTab,
  onClose,
}: {
  initialTab: 'visual' | 'qr';
  onClose: () => void;
}) {
  const router = useRouter();
  const {
    products,
    projects,
    settings,
    addProductsToProject,
    addCapture,
    pushToast,
  } = useHub();

  const [activeTab, setActiveTab] = useState<'visual' | 'qr'>(initialTab);
  const [targetProjectId, setTargetProjectId] = useState<string>(projects[0]?.id || '');
  const [hideWholesale, setHideWholesale] = useState(false);

  // Visual Search state
  const [queryImage, setQueryImage] = useState<string>('');
  const [querySource, setQuerySource] = useState<'Camera thực tế' | 'Upload'>('Upload');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [result, setResult] = useState<VisualSearchResponse | null>(null);
  const [savedToInbox, setSavedToInbox] = useState(false);

  // Shared live camera state (used by both Visual Capture and QR Scanner)
  const [cameraMode, setCameraMode] = useState<'off' | 'visual' | 'qr'>('off');
  const [cameraError, setCameraError] = useState('');
  const [cameraStarting, setCameraStarting] = useState(false);

  // QR Scanner state
  const [qrDecodedProduct, setQrDecodedProduct] = useState<Product | null>(null);
  const [qrStatusMsg, setQrStatusMsg] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [sampleQrUrls, setSampleQrUrls] = useState<Record<string, string>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null);
  const qrImageInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  // Generate compact scannable QR previews for the first 4 showroom products
  useEffect(() => {
    let active = true;
    const sampleProducts = products.slice(0, 4);
    Promise.all(
      sampleProducts.map(async (p) => {
        const url = await QRCode.toDataURL(buildProductQrPayload(p), {
          width: 112,
          margin: 1,
          color: { dark: '#0A1128', light: '#FFFFFF' },
        });
        return [p.id, url] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        setSampleQrUrls(Object.fromEntries(entries));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [products]);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraMode('off');
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  const resolveProductFromQr = useCallback(
    (rawText: string) => {
      const token = parseProductQrPayload(rawText);
      if (!token) {
        setQrStatusMsg('Không đọc được nội dung hợp lệ từ mã QR.');
        return false;
      }
      const lower = token.toLowerCase();
      const matched = products.find(
        (p) =>
          p.id.toLowerCase() === lower ||
          p.sku.toLowerCase() === lower ||
          p.name.toLowerCase().includes(lower)
      );
      if (matched) {
        setQrDecodedProduct(matched);
        setQrStatusMsg('');
        pushToast(`Đã quét mẫu showroom: ${matched.name}`);
        return true;
      }
      setQrDecodedProduct(null);
      setQrStatusMsg(`Không tìm thấy sản phẩm khớp với mã "${token}".`);
      return false;
    },
    [products, pushToast]
  );

  const attachVideoElement = useCallback(
    (node: HTMLVideoElement | null) => {
      videoRef.current = node;
      if (!node || !streamRef.current) return;
      node.srcObject = streamRef.current;
      node.play().catch(() => {});

      if (cameraMode === 'qr') {
        if (scanTimerRef.current !== null) {
          window.clearInterval(scanTimerRef.current);
        }
        const canvas = document.createElement('canvas');
        scanTimerRef.current = window.setInterval(() => {
          const video = videoRef.current;
          if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
            return;
          }
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (decoded?.data) {
            const found = resolveProductFromQr(decoded.data);
            if (found) {
              stopCamera();
            }
          }
        }, 180);
      }
    },
    [cameraMode, resolveProductFromQr, stopCamera]
  );

  const runVisualSearch = useCallback(
    async (imageDataUrl: string, source: 'Camera thực tế' | 'Upload') => {
      setQueryImage(imageDataUrl);
      setQuerySource(source);
      setSearching(true);
      setSearchError('');
      setResult(null);
      setSavedToInbox(false);

      try {
        const compressed = await compressImageToJpeg(imageDataUrl);
        setQueryImage(compressed);

        const response = await fetch('/api/visual-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: compressed,
            catalog: products.map((p) => ({
              id: p.id,
              name: p.name,
              category: p.category,
              material: p.material,
              dimensions: p.dimensions,
              actualColor: p.actualColor,
              image: p.image,
            })),
          }),
        });

        const payload = (await response.json()) as VisualSearchResponse & { error?: string };
        if (!response.ok) {
          throw new Error(payload.error || 'Không thể nhận diện hình ảnh lúc này.');
        }

        setResult(payload);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Đã xảy ra lỗi khi nhận diện ảnh.';
        setSearchError(msg);
      } finally {
        setSearching(false);
      }
    },
    [products]
  );

  const handleOpenCamera = async (mode: 'visual' | 'qr') => {
    setCameraError('');
    setQrStatusMsg('');
    if (cameraMode === mode) {
      stopCamera();
      return;
    }
    stopCamera();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      if (mode === 'visual') {
        cameraFallbackInputRef.current?.click();
      } else {
        qrImageInputRef.current?.click();
      }
      return;
    }

    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraMode(mode);
      setCameraStarting(false);
    } catch {
      setCameraStarting(false);
      setCameraError(
        'Trình duyệt chưa cấp quyền camera trực tiếp. Bạn có thể chọn ảnh từ máy hoặc chụp qua trình camera thiết bị.'
      );
      if (mode === 'visual') {
        cameraFallbackInputRef.current?.click();
      } else {
        qrImageInputRef.current?.click();
      }
    }
  };

  const handleCaptureVisualSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    stopCamera();
    void runVisualSearch(dataUrl, 'Camera thực tế');
  };

  const handleVisualFileInput = (
    e: React.ChangeEvent<HTMLInputElement>,
    source: 'Camera thực tế' | 'Upload'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void runVisualSearch(reader.result, source);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrStatusMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data) {
          resolveProductFromQr(decoded.data);
        } else {
          setQrDecodedProduct(null);
          setQrStatusMsg('Không phát hiện mã QR rõ nét trong ảnh vừa chọn.');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleQuickSamplePhoto = async (sampleProduct: Product) => {
    try {
      const dataUrl = sampleProduct.image.startsWith('data:')
        ? sampleProduct.image
        : await fetchImageAsDataUrl(sampleProduct.image);
      await runVisualSearch(dataUrl, 'Upload');
    } catch {
      setSearchError('Không tải được ảnh mẫu thử. Vui lòng tải ảnh trực tiếp từ máy.');
    }
  };

  const handleSaveToCaptureInbox = () => {
    if (!queryImage || !result || savedToInbox) return;
    addCapture({
      title: result.detectedTitle,
      source: querySource,
      note: `Khách hỏi tại showroom • Phong cách: ${result.detectedStyle} • Màu: ${result.detectedColor}. ${result.summary}`,
      image: queryImage,
      suggestedCategory: result.detectedCategory,
      suggestedMaterial: result.detectedMaterial,
      suggestedDimensions: result.detectedDimensions,
    });
    setSavedToInbox(true);
  };

  const handleAddToBoq = (product: Product) => {
    const targetId = targetProjectId || projects[0]?.id;
    if (!targetId) {
      pushToast('Chưa có dự án BOQ nào để thêm sản phẩm.', 'info');
      return;
    }
    addProductsToProject(targetId, [product.id]);
  };

  const handleSwitchTab = (next: 'visual' | 'qr') => {
    if (next === activeTab) return;
    stopCamera();
    setCameraError('');
    setActiveTab(next);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 bg-sidebar/60 flex items-center justify-center p-3 sm:p-4"
      onClick={handleClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.985 }}
        transition={{ duration: 0.16 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-surface rounded-lg border border-outline-variant shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
              {activeTab === 'qr' ? <QrCode className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-[17px] text-on-surface truncate">
                Tra cứu nhanh Showroom &amp; Sales
              </h2>
              <p className="text-[11px] text-on-surface-variant truncate">
                Quét tem QR mẫu trưng bày hoặc chụp/tải ảnh khách gửi để đối chiếu giá tức thì
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setHideWholesale((v) => !v)}
              title={hideWholesale ? 'Hiện giá sỉ nội bộ' : 'Ẩn giá sỉ khi đưa màn hình cho khách xem'}
              className={`h-8 px-2.5 rounded-md border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                hideWholesale
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-outline bg-surface text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {hideWholesale ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {hideWholesale ? 'Đang ẩn giá sỉ' : 'Chế độ cho khách xem'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Đóng"
              className="p-1.5 rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-5 pt-3.5 pb-3 border-b border-outline-variant bg-surface flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-md bg-surface-container border border-outline-variant">
            <button
              type="button"
              onClick={() => handleSwitchTab('visual')}
              className={`relative h-8 px-3.5 rounded text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                activeTab === 'visual'
                  ? 'text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {activeTab === 'visual' && (
                <motion.span
                  layoutId="showroom-lookup-tab"
                  transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 rounded bg-primary"
                />
              )}
              <Sparkles className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">Tìm bằng ảnh khách gửi</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('qr')}
              className={`relative h-8 px-3.5 rounded text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                activeTab === 'qr'
                  ? 'text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {activeTab === 'qr' && (
                <motion.span
                  layoutId="showroom-lookup-tab"
                  transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 rounded bg-primary"
                />
              )}
              <QrCode className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">Quét QR mẫu Showroom</span>
            </button>
          </div>

          {projects.length > 0 && (
            <div className="flex items-center gap-2 text-[12px]">
              <span className="text-on-surface-variant whitespace-nowrap">Thêm nhanh vào BOQ:</span>
              <select
                value={targetProjectId}
                onChange={(e) => setTargetProjectId(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-outline bg-surface text-[12px] font-medium text-on-surface max-w-[200px]"
              >
                {projects.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {activeTab === 'visual' ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleVisualFileInput(e, 'Upload')}
                className="hidden"
              />
              <input
                ref={cameraFallbackInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleVisualFileInput(e, 'Camera thực tế')}
                className="hidden"
              />

              {/* Capture / Upload Controls */}
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-4 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-semibold text-on-surface">
                      Đưa ảnh sản phẩm khách hỏi để đối chiếu toàn danh mục ({products.length} mẫu)
                    </div>
                    <div className="text-[12px] text-on-surface-variant">
                      Hỗ trợ ảnh chụp thực tế tại showroom, ảnh Zalo/Pinterest khách gửi.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={searching}
                      className="h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium text-on-surface hover:bg-surface-container inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Upload className="w-4 h-4 text-primary" />
                      Tải ảnh khách gửi
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOpenCamera('visual')}
                      disabled={cameraStarting || searching}
                      className="h-9 px-3.5 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Camera className="w-4 h-4" />
                      {cameraStarting
                        ? 'Đang mở...'
                        : cameraMode === 'visual'
                        ? 'Đóng camera'
                        : 'Chụp ảnh ngay'}
                    </button>
                  </div>
                </div>

                {/* Live camera viewfinder for visual search */}
                {cameraMode === 'visual' && (
                  <div className="rounded-md overflow-hidden border border-outline bg-sidebar p-2.5 space-y-2">
                    <div className="relative aspect-video rounded overflow-hidden bg-black">
                      <video
                        ref={attachVideoElement}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="h-8 px-3 rounded border border-white/20 text-[12px] text-white/90 hover:bg-white/10"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={handleCaptureVisualSnapshot}
                        className="h-8 px-4 rounded bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary inline-flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Chụp &amp; nhận diện ngay
                      </button>
                    </div>
                  </div>
                )}

                {cameraError && (
                  <p className="text-[12px] text-on-surface-variant bg-surface border border-outline-variant rounded px-3 py-2">
                    {cameraError}
                  </p>
                )}

                {/* Quick test sample strip */}
                {!queryImage && cameraMode === 'off' && products.length > 0 && (
                  <div className="pt-2 border-t border-outline-variant/80">
                    <div className="text-[11px] font-medium text-on-surface-variant mb-2">
                      Thử nhanh nhận diện AI với ảnh mẫu thực tế:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {products.slice(0, 4).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => void handleQuickSamplePhoto(p)}
                          className="inline-flex items-center gap-2 pr-3 pl-1.5 py-1 rounded-md border border-outline-variant bg-surface hover:border-primary transition-colors text-left"
                        >
                          <div className="w-7 h-7 rounded overflow-hidden shrink-0">
                            <FallbackImage
                              src={p.image}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-[12px] font-medium text-on-surface truncate max-w-[160px]">
                            {p.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Query Photo + Analysis Status */}
              {queryImage && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  <div className="md:col-span-4 rounded-md border border-outline-variant bg-surface overflow-hidden">
                    <div className="aspect-square bg-surface-container">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={queryImage}
                        alt="Ảnh sản phẩm khách hỏi"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3 border-t border-outline-variant bg-surface-container-low space-y-1">
                      <div className="text-[11px] font-semibold uppercase text-on-surface-variant">
                        Ảnh khách hàng cung cấp
                      </div>
                      {result && (
                        <>
                          <div className="text-[13px] font-semibold text-on-surface">
                            {result.detectedTitle}
                          </div>
                          <div className="text-[11px] text-on-surface-variant">
                            {result.detectedCategory} • {result.detectedMaterial}
                          </div>
                          <div className="text-[11px] text-on-surface-variant">
                            Phong cách: {result.detectedStyle} • Ước lượng: {result.detectedDimensions}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="md:col-span-8 space-y-3">
                    {searching && (
                      <div className="rounded-md border border-outline-variant bg-surface-container-low p-6 flex flex-col items-center justify-center text-center gap-2.5">
                        <Loader2 className="w-6 h-6 text-primary animate-spin" />
                        <div className="text-[14px] font-semibold text-on-surface">
                          Đang phân tích hình ảnh &amp; đối chiếu danh mục...
                        </div>
                        <div className="text-[12px] text-on-surface-variant">
                          So khớp kiểu dáng, chất liệu, màu sắc và xếp hạng mẫu gần nhất
                        </div>
                      </div>
                    )}

                    {searchError && (
                      <div className="rounded-md border border-error/30 bg-error/8 p-4 flex items-start gap-2.5 text-[13px] text-error">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>{searchError}</div>
                      </div>
                    )}

                    {result && !searching && (
                      <>
                        {/* Summary callout */}
                        <div
                          className={`rounded-md border p-3.5 flex items-start justify-between gap-3 ${
                            result.exactMatchFound
                              ? 'border-emerald-700/30 bg-emerald-700/8'
                              : 'border-amber-600/35 bg-amber-600/8'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="text-[12px] font-semibold text-on-surface flex items-center gap-1.5">
                              {result.exactMatchFound ? (
                                <>
                                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                                  <span>Đã tìm thấy mẫu khớp trong danh mục Showroom</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-4 h-4 text-amber-700 shrink-0" />
                                  <span>
                                    Chưa có mẫu giống 100% — gợi ý mẫu tương tự &amp; lưu tìm nguồn
                                  </span>
                                </>
                              )}
                            </div>
                            {result.summary && (
                              <p className="text-[12px] text-on-surface-variant">{result.summary}</p>
                            )}
                          </div>
                        </div>

                        {/* Top Matched Catalog Items */}
                        {result.matches.length > 0 ? (
                          <div className="space-y-2.5">
                            {result.matches.map((match) => {
                              const prod = productMap.get(match.productId);
                              if (!prod) return null;
                              const badgeStyle =
                                match.similarity >= 80
                                  ? 'bg-emerald-700 text-white'
                                  : match.similarity >= 50
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-surface-container text-on-surface-variant border border-outline-variant';
                              const badgeLabel =
                                match.similarity >= 80
                                  ? 'Khớp mẫu'
                                  : match.similarity >= 50
                                  ? 'Gần giống'
                                  : 'Gợi ý thay thế';

                              return (
                                <div
                                  key={prod.id}
                                  className="rounded-md border border-outline-variant bg-surface p-3.5 flex flex-col sm:flex-row gap-3.5 hover:border-primary/50 transition-colors"
                                >
                                  <div className="w-20 h-20 rounded overflow-hidden border border-outline-variant shrink-0 bg-surface-container">
                                    <FallbackImage
                                      src={prod.image}
                                      alt={prod.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  <div className="flex-1 min-w-0 space-y-2">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="text-[14px] font-bold text-on-surface truncate">
                                          {prod.name}
                                        </div>
                                        <div className="text-[11px] text-on-surface-variant">
                                          {prod.category} • {prod.dimensions} • {prod.material}
                                        </div>
                                      </div>
                                      <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-semibold shrink-0 tabular-nums ${badgeStyle}`}
                                      >
                                        {match.similarity}% • {badgeLabel}
                                      </span>
                                    </div>

                                    {match.reason && (
                                      <p className="text-[12px] text-on-surface-variant leading-snug">
                                        {match.reason}
                                      </p>
                                    )}

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-outline-variant/70">
                                      <div className="flex flex-wrap items-baseline gap-3">
                                        <div>
                                          <span className="text-[10px] uppercase text-on-surface-variant block">
                                            Giá bán lẻ
                                          </span>
                                          <span className="font-mono font-bold text-[15px] text-primary tabular-nums">
                                            {formatCurrency(prod.retailPrice, settings.currency)}
                                          </span>
                                        </div>
                                        {!hideWholesale && (
                                          <div>
                                            <span className="text-[10px] uppercase text-on-surface-variant block">
                                              Giá sỉ / Dự án
                                            </span>
                                            <span className="font-mono font-semibold text-[13px] text-on-surface tabular-nums">
                                              {formatCurrency(prod.wholesalePrice, settings.currency)}
                                            </span>
                                          </div>
                                        )}
                                        <ProductStatusBadge status={prod.status} />
                                      </div>

                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleAddToBoq(prod)}
                                          className="h-8 px-2.5 rounded border border-outline bg-surface text-[12px] font-semibold text-on-surface hover:bg-surface-container inline-flex items-center gap-1"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                          BOQ
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            handleClose();
                                            router.push(`/products/${prod.id}`);
                                          }}
                                          className="h-8 px-2.5 rounded bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary inline-flex items-center gap-1"
                                        >
                                          Chi tiết
                                          <ArrowUpRight className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="rounded-md border border-outline-variant bg-surface-container-low p-4 text-[13px] text-on-surface-variant">
                            Không có sản phẩm tương tự nào trong danh mục hiện tại. Bạn có thể lưu ngay mẫu này vào Capture Inbox để tìm xưởng hoặc báo giá gia công riêng.
                          </div>
                        )}

                        {/* Fallback / Bespoke Sourcing to Capture Inbox */}
                        <div className="rounded-md border border-outline-variant bg-surface-container-low p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="text-[12px] text-on-surface-variant">
                            <span className="font-semibold text-on-surface">
                              Khách cần đúng mẫu này hoặc đặt xưởng riêng?
                            </span>{' '}
                            Lưu ảnh cùng thông số AI trích xuất vào Capture Inbox cho bộ phận mua hàng.
                          </div>
                          <button
                            type="button"
                            onClick={handleSaveToCaptureInbox}
                            disabled={savedToInbox}
                            className={`h-8 px-3.5 rounded-md text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                              savedToInbox
                                ? 'bg-emerald-700/15 text-emerald-700 border border-emerald-700/30'
                                : 'bg-surface border border-primary text-primary hover:bg-primary hover:text-on-primary'
                            }`}
                          >
                            {savedToInbox ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Đã lưu Capture Inbox
                              </>
                            ) : (
                              <>
                                <Inbox className="w-3.5 h-3.5" />
                                Lưu vào Capture Inbox
                              </>
                            )}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* TAB 2: SHOWROOM QR SCANNER */
            <div className="space-y-4">
              <input
                ref={qrImageInputRef}
                type="file"
                accept="image/*"
                onChange={handleQrImageUpload}
                className="hidden"
              />

              <div className="rounded-md border border-outline-variant bg-surface-container-low p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-semibold text-on-surface">
                      Quét tem QR gắn trực tiếp trên mẫu tại Showroom
                    </div>
                    <div className="text-[12px] text-on-surface-variant">
                      Hiển thị chính xác 100% giá bán lẻ, giá dự án, thông số và mô hình 3D trong 1 giây.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => qrImageInputRef.current?.click()}
                      className="h-9 px-3 rounded-md border border-outline bg-surface text-[12px] font-medium text-on-surface hover:bg-surface-container inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5 text-primary" />
                      Đọc QR từ ảnh
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOpenCamera('qr')}
                      disabled={cameraStarting}
                      className="h-9 px-3.5 rounded-md bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <ScanLine className="w-4 h-4" />
                      {cameraStarting
                        ? 'Đang mở...'
                        : cameraMode === 'qr'
                        ? 'Tắt máy quét'
                        : 'Bật Camera quét QR'}
                    </button>
                  </div>
                </div>

                {/* Live QR Camera Viewfinder */}
                {cameraMode === 'qr' && (
                  <div className="rounded-md overflow-hidden border border-outline bg-sidebar p-2.5 space-y-2">
                    <div className="relative aspect-video rounded overflow-hidden bg-black">
                      <video
                        ref={attachVideoElement}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="w-44 h-44 rounded-lg border-2 border-white/90 shadow-[0_0_0_9999px_rgba(10,17,40,0.45)]" />
                      </div>
                      <div className="absolute bottom-2.5 inset-x-0 text-center">
                        <span className="inline-block px-3 py-1 rounded bg-sidebar/85 text-white text-[11px] font-medium">
                          Đưa tem QR Showroom vào khung vuông để tự động nhận diện
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {cameraError && (
                  <p className="text-[12px] text-on-surface-variant bg-surface border border-outline-variant rounded px-3 py-2">
                    {cameraError}
                  </p>
                )}

                {/* Quick manual code / pasted QR lookup */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!manualCode.trim()) return;
                    resolveProductFromQr(manualCode);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Hoặc nhập nhanh mã tem / tên mẫu (VD: prod-1 hoặc Đèn thả mây)..."
                    className="flex-1 h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-md border border-outline bg-surface text-[12px] font-semibold text-on-surface hover:bg-surface-container shrink-0"
                  >
                    Tra cứu
                  </button>
                </form>

                {qrStatusMsg && (
                  <div className="text-[12px] text-error bg-error/10 border border-error/25 rounded px-3 py-2">
                    {qrStatusMsg}
                  </div>
                )}
              </div>

              {/* Decoded Showroom Product Result Card */}
              {qrDecodedProduct && (
                <div className="rounded-md border-2 border-primary bg-surface p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="w-28 h-28 rounded-md overflow-hidden border border-outline-variant shrink-0 bg-surface-container">
                      <FallbackImage
                        src={qrDecodedProduct.image}
                        alt={qrDecodedProduct.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-700 text-white text-[11px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          Khớp QR 100%
                        </span>
                        <ProductStatusBadge status={qrDecodedProduct.status} />
                        <span className="text-[11px] text-on-surface-variant">
                          {qrDecodedProduct.category}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-[19px] text-on-surface leading-tight">
                        {qrDecodedProduct.name}
                      </h3>
                      <div className="text-[12px] text-on-surface-variant">
                        Chất liệu: <strong className="text-on-surface">{qrDecodedProduct.material}</strong> • Kích thước:{' '}
                        <span className="font-mono text-on-surface">{qrDecodedProduct.dimensions}</span>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-6 pt-1">
                        <div>
                          <div className="text-[10px] uppercase font-semibold text-on-surface-variant">
                            Giá bán lẻ niêm yết
                          </div>
                          <div className="font-mono font-bold text-[22px] text-primary tabular-nums">
                            {formatCurrency(qrDecodedProduct.retailPrice, settings.currency)}
                          </div>
                        </div>
                        {!hideWholesale && (
                          <div>
                            <div className="text-[10px] uppercase font-semibold text-on-surface-variant">
                              Giá sỉ / Dự án (nội bộ)
                            </div>
                            <div className="font-mono font-bold text-[17px] text-on-surface tabular-nums">
                              {formatCurrency(qrDecodedProduct.wholesalePrice, settings.currency)}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-outline-variant">
                    <button
                      type="button"
                      onClick={() => handleAddToBoq(qrDecodedProduct)}
                      className="h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-semibold text-on-surface hover:bg-surface-container inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Thêm vào BOQ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        router.push(`/products/${qrDecodedProduct.id}`);
                      }}
                      className="h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary inline-flex items-center gap-1.5"
                    >
                      <Box className="w-4 h-4" />
                      Mở chi tiết &amp; 3D
                    </button>
                  </div>
                </div>
              )}

              {/* Printable / Scannable Showroom Sample Tags */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Tem QR mẫu trưng bày tại Showroom (chạm để thử quét nhanh)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {products.slice(0, 4).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => resolveProductFromQr(buildProductQrPayload(p))}
                      className="flex items-center gap-3 p-2.5 rounded-md border border-outline-variant bg-surface hover:border-primary text-left transition-colors"
                    >
                      <div className="w-14 h-14 rounded bg-white border border-outline-variant p-1 shrink-0 flex items-center justify-center">
                        {sampleQrUrls[p.id] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={sampleQrUrls[p.id]}
                            alt={`QR ${p.name}`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <QrCode className="w-6 h-6 text-on-surface-variant" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold text-on-surface truncate">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-on-surface-variant truncate">
                          {p.category} • {p.dimensions}
                        </div>
                        <div className="font-mono text-[12px] font-bold text-primary tabular-nums mt-0.5">
                          {formatCurrency(p.retailPrice, settings.currency)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
