'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, ImagePlus, Link2, Upload, X, Check } from 'lucide-react';
import { useHub, useHubOverlay } from '@/lib/store';
import { IMAGES } from '@/lib/seed-data';
import type { MediaCategory, MediaFolder } from '@/lib/types';
import { FallbackImage } from './FallbackImage';

const SAMPLE_IMAGES = [
  { label: 'Đèn thả mây tre', url: IMAGES.rattanLamp },
  { label: 'Bình gốm men rạn', url: IMAGES.ceramicVase },
  { label: 'Ghế thư giãn gỗ tần bì', url: IMAGES.ashChair },
  { label: 'Đèn bàn đồng thau', url: IMAGES.brassLamp },
  { label: 'Khay trà tre đan', url: IMAGES.bambooTray },
];

function compressImageDataUrl(dataUrl: string, maxEdge = 1024, quality = 0.85): Promise<string> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h || (w <= maxEdge && h <= maxEdge)) {
        resolve(dataUrl);
        return;
      }
      const scale = maxEdge / Math.max(w, h);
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

export function ProductModals() {
  const {
    addProductModalOpen,
    setAddProductModalOpen,
    uploadModalOpen,
    setUploadModalOpen,
  } = useHubOverlay();
  const { addProduct, addMediaAsset, products, categories } = useHub();

  return (
    <>
      <AnimatePresence>
        {addProductModalOpen && (
          <AddProductModal
            categories={categories}
            onClose={() => setAddProductModalOpen(false)}
            onSubmit={(data) => {
              addProduct(data);
              setAddProductModalOpen(false);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {uploadModalOpen && (
          <UploadMediaModal
            products={products.map((p) => ({ id: p.id, sku: p.sku, name: p.name }))}
            onClose={() => setUploadModalOpen(false)}
            onSubmit={(asset) => {
              addMediaAsset(asset);
              setUploadModalOpen(false);
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function AddProductModal({
  categories,
  onClose,
  onSubmit,
}: {
  categories: { id: string; name: string; children: { id: string; name: string }[] }[];
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    category: string;
    subCategory?: string;
    material: string;
    dimensions: string;
    weightKg: number;
    moq: string;
    wholesalePrice: number;
    retailPrice: number;
    materialCost: number;
    laborCost: number;
    packagingCost: number;
    image: string;
    hasActualPhoto: boolean;
    supplier?: string;
  }) => void;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState(categories[0]?.name || 'Đèn Decor');
  const [subCategory, setSubCategory] = useState('');
  const [material, setMaterial] = useState('Mây tự nhiên xử lý ẩm');
  const [dimensions, setDimensions] = useState('Ø40 × 35 cm');
  const [weightKg, setWeightKg] = useState('');
  const [moq, setMoq] = useState('');
  const [supplier, setSupplier] = useState('');
  const [materialCost, setMaterialCost] = useState('380000');
  const [laborCost, setLaborCost] = useState('290000');
  const [packagingCost, setPackagingCost] = useState('95000');
  const [wholesalePrice, setWholesalePrice] = useState('1250000');
  const [retailPrice, setRetailPrice] = useState('1650000');
  const [image, setImage] = useState(IMAGES.rattanLamp);
  const [imageSourceLabel, setImageSourceLabel] = useState('Ảnh mẫu có sẵn');
  const [hasActualPhoto, setHasActualPhoto] = useState(true);
  const [error, setError] = useState('');

  // Image upload & live camera capture state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraStarting, setCameraStarting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const attachVideoElement = useCallback((node: HTMLVideoElement | null) => {
    videoRef.current = node;
    if (node && streamRef.current) {
      node.srcObject = streamRef.current;
      node.play().catch(() => {});
    }
  }, []);

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    source: 'device' | 'camera'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const optimized = await compressImageDataUrl(reader.result);
        setImage(optimized);
        setImageSourceLabel(
          source === 'camera'
            ? `Ảnh chụp từ Camera (${file.name})`
            : `Ảnh từ thiết bị (${file.name})`
        );
        if (source === 'camera') {
          setHasActualPhoto(true);
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleOpenCamera = async () => {
    setCameraError('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      cameraFallbackInputRef.current?.click();
      return;
    }
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setCameraStarting(false);
    } catch {
      setCameraStarting(false);
      setCameraError(
        'Không thể mở camera trực tiếp trên trình duyệt này. Đang mở trình chụp/chọn ảnh từ thiết bị.'
      );
      cameraFallbackInputRef.current?.click();
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxEdge = 1024;
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setImage(dataUrl);
    setImageSourceLabel('Ảnh chụp trực tiếp từ Camera');
    setHasActualPhoto(true);
    stopCamera();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Vui lòng nhập tên sản phẩm.');
      return;
    }
    stopCamera();
    onSubmit({
      name: name.trim(),
      category,
      subCategory: subCategory.trim() || undefined,
      material: material.trim() || 'Đang cập nhật',
      dimensions: dimensions.trim() || 'Đang cập nhật',
      weightKg: weightKg.trim() ? Number(weightKg) || 0 : 0,
      moq: moq.trim(),
      wholesalePrice: Number(wholesalePrice) || 0,
      retailPrice: Number(retailPrice) || 0,
      materialCost: Number(materialCost) || 0,
      laborCost: Number(laborCost) || 0,
      packagingCost: Number(packagingCost) || 0,
      image,
      hasActualPhoto,
      supplier: supplier.trim(),
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
          <h2 className="font-display font-bold text-[18px] text-on-surface">
            Thêm sản phẩm mới
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng"
            className="p-1.5 rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="text-[13px] text-error bg-error/10 border border-error/30 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <label className="block">
            <span className="text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide">
              Tên sản phẩm *
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
              placeholder="VD: Đèn lồng mây đan tổ ong Ø50"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Danh mục
              </span>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setSubCategory('');
                }}
                className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Danh mục con{' '}
                <span className="normal-case font-normal text-on-surface-variant/75">(tùy chọn)</span>
              </span>
              <select
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
              >
                <option value="">-- Chung theo danh mục --</option>
                {(categories.find((c) => c.name === category)?.children || []).map((ch) => (
                  <option key={ch.id} value={ch.name}>
                    {ch.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Chất liệu
              </span>
              <input
                type="text"
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Kích thước
              </span>
              <input
                type="text"
                value={dimensions}
                onChange={(e) => setDimensions(e.target.value)}
                className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] font-mono tabular-nums focus:outline-none focus:border-primary"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Trọng lượng (kg){' '}
                <span className="normal-case font-normal text-on-surface-variant/75">(tùy chọn)</span>
              </span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="VD: 1.8"
                className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] font-mono tabular-nums focus:outline-none focus:border-primary"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide">
                MOQ{' '}
                <span className="normal-case font-normal text-on-surface-variant/75">(tùy chọn)</span>
              </span>
              <input
                type="text"
                value={moq}
                onChange={(e) => setMoq(e.target.value)}
                placeholder="VD: 10 chiếc"
                className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Nhà cung cấp{' '}
                <span className="normal-case font-normal text-on-surface-variant/75">(tùy chọn)</span>
              </span>
              <input
                type="text"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="VD: Xưởng Mây Tre Phú Vinh"
                className="mt-1.5 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
              />
            </label>
          </div>

          <div className="p-4 rounded-md bg-surface-container-low border border-outline-variant space-y-3">
            <p className="text-[12px] font-semibold text-on-surface uppercase tracking-wide">
              Cấu thành giá bán (VND)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <label className="block">
                <span className="text-[11px] text-on-surface-variant">Chi phí vật tư</span>
                <input
                  type="number"
                  value={materialCost}
                  onChange={(e) => setMaterialCost(e.target.value)}
                  className="mt-1 w-full h-8 px-2.5 rounded border border-outline bg-surface text-[12px] font-mono tabular-nums focus:outline-none focus:border-primary"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-on-surface-variant">Chi phí nhân công</span>
                <input
                  type="number"
                  value={laborCost}
                  onChange={(e) => setLaborCost(e.target.value)}
                  className="mt-1 w-full h-8 px-2.5 rounded border border-outline bg-surface text-[12px] font-mono tabular-nums focus:outline-none focus:border-primary"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-on-surface-variant">Chi phí đóng gói</span>
                <input
                  type="number"
                  value={packagingCost}
                  onChange={(e) => setPackagingCost(e.target.value)}
                  className="mt-1 w-full h-8 px-2.5 rounded border border-outline bg-surface text-[12px] font-mono tabular-nums focus:outline-none focus:border-primary"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-on-surface-variant">Giá sỉ</span>
                <input
                  type="number"
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  className="mt-1 w-full h-8 px-2.5 rounded border border-outline bg-surface text-[12px] font-mono tabular-nums focus:outline-none focus:border-primary"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-on-surface-variant">Giá bán lẻ</span>
                <input
                  type="number"
                  value={retailPrice}
                  onChange={(e) => setRetailPrice(e.target.value)}
                  className="mt-1 w-full h-8 px-2.5 rounded border border-outline bg-surface text-[12px] font-mono tabular-nums focus:outline-none focus:border-primary"
                />
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <span className="text-[12px] font-semibold text-on-surface-variant uppercase tracking-wide block">
              Chọn ảnh đại diện sản phẩm
            </span>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleFileChange(e, 'device')}
              className="hidden"
            />
            <input
              ref={cameraFallbackInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handleFileChange(e, 'camera')}
              className="hidden"
            />

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5 p-3 rounded-md border border-outline-variant bg-surface-container-low">
              <div className="w-20 h-20 rounded-md overflow-hidden border border-outline-variant bg-surface shrink-0">
                <FallbackImage
                  src={image}
                  alt={name || 'Ảnh đại diện sản phẩm'}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <div>
                  <p className="text-[13px] font-semibold text-on-surface truncate">
                    {imageSourceLabel}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    Hỗ trợ tải ảnh từ điện thoại/thư mục hoặc chụp ảnh thực tế trực tiếp.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 px-3 rounded-md border border-outline bg-surface text-[12px] font-medium text-on-surface hover:bg-surface-container transition-colors inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-primary" />
                    Tải ảnh từ máy / thư mục
                  </button>
                  <button
                    type="button"
                    onClick={cameraOpen ? stopCamera : handleOpenCamera}
                    disabled={cameraStarting}
                    className="h-8 px-3 rounded-md bg-primary text-on-primary text-[12px] font-medium hover:bg-secondary transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {cameraStarting
                      ? 'Đang mở camera...'
                      : cameraOpen
                      ? 'Đóng camera'
                      : 'Chụp ảnh từ Camera'}
                  </button>
                </div>
              </div>
            </div>

            {cameraError && (
              <p className="text-[12px] text-on-surface-variant bg-surface-container rounded-md px-3 py-2 border border-outline-variant">
                {cameraError}
              </p>
            )}

            {cameraOpen && (
              <div className="rounded-md overflow-hidden border border-outline bg-sidebar space-y-2 p-2.5">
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
                    className="h-8 px-3 rounded-md border border-white/20 text-[12px] font-medium text-white/90 hover:bg-white/10 transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    className="h-8 px-3.5 rounded-md bg-primary text-on-primary text-[12px] font-semibold hover:bg-secondary transition-colors inline-flex items-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Chụp ảnh ngay
                  </button>
                </div>
              </div>
            )}

            <div>
              <p className="text-[11px] font-medium text-on-surface-variant mb-1.5">
                Hoặc chọn nhanh ảnh mẫu
              </p>
              <div className="grid grid-cols-5 gap-2">
                {SAMPLE_IMAGES.map((item) => {
                  const selected = image === item.url;
                  return (
                    <button
                      key={item.url}
                      type="button"
                      onClick={() => {
                        setImage(item.url);
                        setImageSourceLabel(`Ảnh mẫu — ${item.label}`);
                      }}
                      className={`relative rounded-md overflow-hidden border-2 transition-colors aspect-square ${
                        selected ? 'border-primary' : 'border-outline-variant hover:border-outline'
                      }`}
                    >
                      <FallbackImage src={item.url} alt={item.label} className="w-full h-full object-cover" />
                      {selected && (
                        <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-[13px] text-on-surface cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hasActualPhoto}
                onChange={(e) => setHasActualPhoto(e.target.checked)}
                className="w-4 h-4 rounded border-outline accent-primary"
              />
              <span>Đánh dấu đã có ảnh thực tế từ xưởng/showroom</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 h-9 rounded-md border border-outline bg-surface text-[13px] font-medium text-on-surface hover:bg-surface-container transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="px-5 h-9 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors"
            >
              Tạo sản phẩm
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

function UploadMediaModal({
  products,
  onClose,
  onSubmit,
}: {
  products: { id: string; sku: string; name: string }[];
  onClose: () => void;
  onSubmit: (asset: {
    filename: string;
    formatLabel: string;
    formatTone: 'navy' | 'penn' | 'indigo';
    sizeLabel: string;
    mediaType?: 'image' | 'video';
    videoUrl?: string;
    source?: 'camera' | 'screenshot' | 'upload' | 'url';
    category: MediaCategory;
    categoryLabel: string;
    folder: MediaFolder;
    image: string;
    linkedSku?: string;
    linkedProductName?: string;
    syncedProductId?: string;
    tags: string[];
  }) => void;
}) {
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [filename, setFilename] = useState('den-tha-may-actual-01.jpg');
  const [imageUrl, setImageUrl] = useState(IMAGES.rattanLamp);
  const [category, setCategory] = useState<MediaCategory>('actual');
  const [folder, setFolder] = useState<MediaFolder>('products/');
  const [linkedProductId, setLinkedProductId] = useState(products[0]?.id || '');
  const [tagsText, setTagsText] = useState('Decor, Showroom, 2026');
  const [sizeLabel, setSizeLabel] = useState('2.4 MB');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [videoUrl, setVideoUrl] = useState<string | undefined>(undefined);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const categoryLabels: Record<MediaCategory, string> = {
    reference: 'Ảnh tham chiếu',
    concept_3d: 'Concept & 3D',
    actual: 'Ảnh / Video thực tế',
    commercial: 'Thương mại',
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    setSizeLabel(`${(file.size / (1024 * 1024)).toFixed(2)} MB`);
    if (file.type.startsWith('video/')) {
      setMediaType('video');
      setVideoUrl(URL.createObjectURL(file));
    } else if (file.type.startsWith('image/')) {
      setMediaType('image');
      setVideoUrl(undefined);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImageUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ext = filename.split('.').pop()?.toUpperCase() || 'JPG';
    const isVid = mediaType === 'video' || ['MP4', 'WEBM', 'MOV'].includes(ext);
    const formatTone = isVid ? 'indigo' : ext === 'PNG' ? 'navy' : 'penn';
    const prod = products.find((p) => p.id === linkedProductId);
    onSubmit({
      filename: filename.trim() || 'media-upload.jpg',
      formatLabel: ext.slice(0, 4),
      formatTone,
      sizeLabel,
      mediaType: isVid ? 'video' : 'image',
      videoUrl: isVid ? videoUrl : undefined,
      source: mode === 'url' ? 'url' : 'upload',
      category,
      categoryLabel: categoryLabels[category],
      folder,
      image: imageUrl.trim() || IMAGES.rattanLamp,
      linkedSku: prod?.sku,
      linkedProductName: prod?.name,
      syncedProductId: prod?.id,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
          <div>
            <h2 className="font-display font-bold text-[18px] text-on-surface">Tải lên Media</h2>
            <p className="text-[12px] text-on-surface-variant">
              Lưu trữ ảnh tham chiếu, mô hình 3D (.GLB), ảnh chụp thực tế hoặc từ URL.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex rounded-md border border-outline-variant overflow-hidden bg-surface-container-low p-0.5">
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`flex-1 flex items-center justify-center gap-1.5 h-8 rounded text-[13px] font-medium transition-colors ${
                mode === 'upload'
                  ? 'bg-surface text-on-surface shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Tải tệp từ máy</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('url')}
              className={`flex-1 flex items-center justify-center gap-1.5 h-8 rounded text-[13px] font-medium transition-colors ${
                mode === 'url'
                  ? 'bg-surface text-on-surface shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Capture từ URL</span>
            </button>
          </div>

          {mode === 'upload' ? (
            <div
              onClick={() => fileRef.current?.click()}
              className="border-2 border-dashed border-outline rounded-md p-5 text-center cursor-pointer hover:bg-surface-container-low transition-colors"
            >
              <ImagePlus className="w-7 h-7 text-primary mx-auto mb-2" />
              <p className="text-[13px] font-medium text-on-surface">
                Nhấn để chọn hình ảnh hoặc video mẫu (.JPG, .PNG, .WEBP, .MP4, .WEBM)
              </p>
              <p className="text-[11px] text-on-surface-variant mt-1">
                Tệp hiện tại: <span className="font-mono">{filename}</span> ({sizeLabel})
              </p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block">
                <span className="text-[12px] font-semibold text-on-surface-variant uppercase">
                  Đường dẫn ảnh (URL)
                </span>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                />
              </label>
              <div className="flex gap-2">
                {SAMPLE_IMAGES.slice(0, 4).map((s) => (
                  <button
                    key={s.url}
                    type="button"
                    onClick={() => {
                      setImageUrl(s.url);
                      setFilename(`${s.label.toLowerCase().replace(/\s+/g, '-')}.jpg`);
                    }}
                    className="w-11 h-11 rounded border border-outline-variant overflow-hidden hover:border-primary"
                    title={s.label}
                  >
                    <FallbackImage src={s.url} alt={s.label} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase">
                Tên tệp
              </span>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] font-mono focus:outline-none focus:border-primary"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase">
                Phân loại Media
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MediaCategory)}
                className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
              >
                <option value="reference">Reference Media</option>
                <option value="concept_3d">Concept & 3D</option>
                <option value="actual">Actual Media</option>
                <option value="commercial">Commercial</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase">
                Thư mục lưu trữ
              </span>
              <select
                value={folder}
                onChange={(e) => setFolder(e.target.value as MediaFolder)}
                className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] font-mono focus:outline-none focus:border-primary"
              >
                <option value="products/">products/</option>
                <option value="capture/camera/">capture/camera/</option>
                <option value="capture/screenshot/">capture/screenshot/</option>
                <option value="capture/internet/">capture/internet/</option>
                <option value="projects/dalat/">projects/dalat/</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-semibold text-on-surface-variant uppercase">
                Gắn vào sản phẩm
              </span>
              <select
                value={linkedProductId}
                onChange={(e) => setLinkedProductId(e.target.value)}
                className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
              >
                <option value="">-- Chưa gắn SKU --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-[12px] font-semibold text-on-surface-variant uppercase">
              Nhãn (cách nhau bởi dấu phẩy)
            </span>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
            />
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-9 rounded-md border border-outline bg-surface text-[13px] font-medium text-on-surface hover:bg-surface-container"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-5 h-9 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
            >
              Lưu vào thư viện
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
